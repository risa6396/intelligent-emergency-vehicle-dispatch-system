import { prisma } from '../config/prisma';
import { DispatchCandidate, DispatchEngine, DispatchWeights } from '../algorithms/dispatch/DispatchEngine';
import { Requirement, IncidentType, preferredCapabilities } from '../algorithms/dispatch/requirements';
import { VehicleStatus } from '../algorithms/dispatch/vehicleStateMachine';
import { dispatchDTO, dispatchInclude, incidentCode } from '../dto/mappers';
import { AppError, badRequest, forbidden, notFound } from '../errors/AppError';
import { ACTIVE_DISPATCH, dispatchRepository } from '../repositories/dispatch.repository';
import { configRepository } from '../repositories/config.repository';
import { vehicleRepository } from '../repositories/vehicle.repository';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor, SYSTEM_ACTOR, auditService } from './audit.service';
import { notificationService } from './notification.service';
import { RouteDTO, routeService } from './route.service';
import { spatialIndex } from './spatialIndex.service';
import { trackingService } from './tracking.service';
import { vehicleService } from './vehicle.service';

const engine = new DispatchEngine();
const WORKLOAD_WINDOW_MS = 6 * 3600 * 1000;
const DISPATCHABLE = ['AVAILABLE', 'RETURNING'];

type DispatchAction = 'accept' | 'start' | 'arrive' | 'complete';

export interface SlotResult {
  ranked: any[];
  rejected: { vehicleId: string; code: string; name: string; reasons: string[] }[];
  recommendedIds: string[];
  preferred: string[];
  trace: { kdSearchK: number; kdCandidates: number; afterCapabilityFilter: number; routesCalculated: number };
}

export const dispatchService = {
  /**
   * Pipeline per requirement:
   * KD-Tree k-nearest (type + status filter) -> capability filter -> A* route per candidate
   * -> ETA -> weighted scoring -> ranking with explanations.
   */
  async recommend(incidentId: string) {
    const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
    if (!incident) throw notFound('Incident');
    if (['RESOLVED', 'CANCELLED'].includes(incident.status)) throw new AppError(409, 'INCIDENT_CLOSED', 'This incident is already closed');

    const cfg = await configRepository.get();
    const weights: DispatchWeights = {
      distance: cfg.distanceWeight, eta: cfg.etaWeight, capability: cfg.capabilityWeight,
      traffic: cfg.trafficWeight, workload: cfg.workloadWeight,
    };
    const reqs = incident.requirements as unknown as Requirement[];
    const existing = await dispatchRepository.activeForIncident(incidentId);
    const assigned: Record<string, number> = {};
    existing.forEach((d) => (assigned[d.vehicle.type] = (assigned[d.vehicle.type] ?? 0) + 1));
    const used = new Set(existing.map((d) => d.vehicleId));
    const since = new Date(Date.now() - WORKLOAD_WINDOW_MS);

    const requirements: (SlotResult & { service: string; count: number; needed: number; capabilities: string[] })[] = [];
    for (const req of reqs) {
      const already = Math.min(req.count, assigned[req.service] ?? 0);
      assigned[req.service] = (assigned[req.service] ?? 0) - already;
      const needed = req.count - already;
      requirements.push({ ...(await this.rankRequirement(incident, req, needed, used, weights, since)), service: req.service, count: req.count, needed, capabilities: req.capabilities });
    }
    return {
      incident: { id: incident.id, code: incidentCode(incident.number), type: incident.type, severity: incident.severity, lat: incident.lat, lon: incident.lon, address: incident.address, status: incident.status },
      weights,
      requirements,
      fulfilled: requirements.every((r) => r.needed === 0),
    };
  },

  async rankRequirement(incident: any, req: Requirement, needed: number, used: Set<string>, weights: DispatchWeights, since: Date): Promise<SlotResult> {
    const empty: SlotResult = { ranked: [], rejected: [], recommendedIds: [], preferred: [], trace: { kdSearchK: 0, kdCandidates: 0, afterCapabilityFilter: 0, routesCalculated: 0 } };
    if (needed <= 0) return empty;

    const filter = (v: { type: string; status: string }) => v.type === req.service && DISPATCHABLE.includes(v.status);
    let k = Math.max(15, needed * 6);
    let near: ReturnType<typeof spatialIndex.nearest> = [];
    let vehicles: Awaited<ReturnType<typeof vehicleRepository.findManyByIds>> = [];
    for (;;) {
      const raw = spatialIndex.nearest(incident.lat, incident.lon, k, filter);
      near = raw.filter((n) => !used.has(n.item.id));
      vehicles = await vehicleRepository.findManyByIds(near.map((n) => n.item.id));
      const capable = vehicles.filter((v) => req.capabilities.every((c) => v.capabilities.some((x) => x.capability.code === c)));
      if (capable.length >= Math.max(5, needed) || raw.length < k || k >= spatialIndex.size) break;
      k *= 3; // widen the KD-Tree search when too few vehicles have the capability
    }

    const preferred = preferredCapabilities(incident.type as IncidentType, incident.severity);
    const kdDistance = new Map(near.map((n) => [n.item.id, n.distanceKm]));
    const workload = await dispatchRepository.recentCounts(vehicles.map((v) => v.id), since);
    const routes = new Map<string, RouteDTO>();
    let afterCapability = 0;

    const candidates: DispatchCandidate[] = await Promise.all(
      vehicles.map(async (v) => {
        const caps = v.capabilities.map((c) => c.capability.code);
        const capable = req.capabilities.every((c) => caps.includes(c));
        let route: RouteDTO | null = null;
        if (capable) {
          afterCapability++;
          route = await routeService.tryCalculate(v, incident, 'A_STAR');
          if (route) routes.set(v.id, route);
        }
        return {
          id: v.id, code: v.code, name: v.name, type: v.type, status: v.status, capabilities: caps,
          workloadCount: workload.get(v.id) ?? 0,
          straightLineKm: kdDistance.get(v.id) ?? 0,
          route: route ? { distanceKm: route.distanceKm, etaMinutes: route.etaMinutes, avgTrafficFactor: route.avgTrafficFactor, algorithm: route.algorithm } : null,
        };
      }),
    );

    const result = engine.rank({ severity: incident.severity, requiredCapabilities: req.capabilities, preferredCapabilities: preferred }, candidates, weights);
    const ranked = result.ranked.map((r) => {
      const route = routes.get(r.candidate.id)!;
      return {
        vehicleId: r.candidate.id, code: r.candidate.code, name: r.candidate.name, type: r.candidate.type, status: r.candidate.status,
        capabilities: r.candidate.capabilities, rank: r.rank, score: r.score,
        distanceKm: route.distanceKm, straightLineKm: r.candidate.straightLineKm, etaMinutes: route.etaMinutes,
        traffic: route.traffic, algorithm: route.algorithm, nodesExpanded: route.nodesExpanded,
        contributions: r.contributions, normalized: r.normalized, explanation: r.explanation,
        routePoints: r.rank <= 3 ? route.points : undefined,
      };
    });
    return {
      ranked,
      rejected: result.rejected.map((r) => ({ vehicleId: r.candidate.id, code: r.candidate.code, name: r.candidate.name, reasons: r.reasons })),
      recommendedIds: ranked.slice(0, needed).map((r) => r.vehicleId),
      preferred,
      trace: { kdSearchK: k, kdCandidates: near.length, afterCapabilityFilter: afterCapability, routesCalculated: routes.size },
    };
  },

  async confirm(body: { incidentId: string; assignments: { vehicleId: string; overrideReason?: string }[] }, actor: Actor) {
    const incident = await prisma.incident.findUnique({ where: { id: body.incidentId } });
    if (!incident) throw notFound('Incident');
    if (['RESOLVED', 'CANCELLED'].includes(incident.status)) throw new AppError(409, 'INCIDENT_CLOSED', 'This incident is already closed');

    const rec = await this.recommend(body.incidentId);
    const rankedAll = rec.requirements.flatMap((r) => r.ranked);
    const recommended = new Set(rec.requirements.flatMap((r) => r.recommendedIds));
    const services = new Set((incident.requirements as unknown as Requirement[]).map((r) => r.service));

    // Validate every assignment before touching anything, so a bad one cannot leave a half-dispatched incident.
    const planned = [];
    const seen = new Set<string>();
    for (const a of body.assignments) {
      if (seen.has(a.vehicleId)) throw badRequest('DUPLICATE_VEHICLE', 'The same vehicle was selected twice');
      seen.add(a.vehicleId);
      const v = await vehicleRepository.findById(a.vehicleId);
      if (!v) throw notFound('Vehicle');
      if (!DISPATCHABLE.includes(v.status))
        throw new AppError(409, 'VEHICLE_UNAVAILABLE', `Vehicle ${v.code} is currently ${v.status.replace('_', ' ').toLowerCase()} and cannot be dispatched.`);
      if (!services.has(v.type as any)) throw badRequest('WRONG_VEHICLE_TYPE', `Vehicle ${v.code} is a ${v.type}, which this incident does not need`);
      const ranked = rankedAll.find((r) => r.vehicleId === v.id);
      const overridden = !recommended.has(v.id);
      if (!ranked && !a.overrideReason?.trim())
        throw badRequest('OVERRIDE_REASON_REQUIRED', `Vehicle ${v.code} does not meet the required capabilities. Enter a reason to override.`);
      const route = await routeService.calculate(v, incident);
      planned.push({ v, ranked, overridden, route, overrideReason: a.overrideReason });
    }

    const results = [];
    for (const p of planned) {
      const dispatch = await prisma.$transaction(async (tx) => {
        const claimed = await tx.vehicle.updateMany({
          where: { id: p.v.id, status: { in: DISPATCHABLE as any } },
          data: { status: 'DISPATCHED', currentIncidentId: incident.id, speed: 0 },
        });
        if (claimed.count !== 1) throw new AppError(409, 'VEHICLE_UNAVAILABLE', `Vehicle ${p.v.code} was just assigned to another incident.`);
        return tx.dispatch.create({
          data: {
            incidentId: incident.id, vehicleId: p.v.id, etaMinutes: p.route.etaMinutes, distanceKm: p.route.distanceKm,
            score: p.ranked?.score ?? null,
            explanation: (p.ranked?.explanation ?? ['Selected manually by the dispatcher']) as any,
            overridden: p.overridden, overrideReason: p.overrideReason ?? null, dispatchedById: actor.id,
            route: { create: { algorithm: p.route.algorithm, distanceKm: p.route.distanceKm, etaMinutes: p.route.etaMinutes, nodeIds: p.route.nodeIds, segmentIds: p.route.segmentIds, points: p.route.points as any } },
          },
          include: dispatchInclude,
        });
      });
      spatialIndex.upsert({ id: p.v.id, lat: p.v.lat, lon: p.v.lon, type: p.v.type, status: 'DISPATCHED' });
      const dto = dispatchDTO(dispatch);
      results.push(dto);
      await auditService.log(actor, p.overridden ? 'Vehicle dispatched (override)' : 'Vehicle dispatched', 'Dispatch', dispatch.id,
        null, { vehicle: p.v.code, incident: incidentCode(incident.number), etaMinutes: Math.round(p.route.etaMinutes), overrideReason: p.overrideReason });
      await prisma.incidentHistory.create({
        data: { incidentId: incident.id, action: 'VEHICLE_DISPATCHED', newValue: { vehicle: p.v.code, etaMinutes: Math.round(p.route.etaMinutes) } as any, reason: p.overrideReason ?? null, userId: actor.id, userName: actor.name },
      });
      broadcast(EVENTS.VEHICLE_DISPATCHED, dto);
      broadcast(EVENTS.VEHICLE_STATUS_CHANGED, { id: p.v.id, code: p.v.code, status: 'DISPATCHED' });
      await notificationService.create({
        type: 'DISPATCH_CONFIRMED', severity: incident.severity, incidentId: incident.id,
        title: `${p.v.code} dispatched`, message: `${p.v.name} to ${incidentCode(incident.number)}, ETA ${Math.round(p.route.etaMinutes)} min.`,
      });
      if (p.v.driverId)
        await notificationService.create({ type: 'DISPATCH_CONFIRMED', severity: incident.severity, incidentId: incident.id, userId: p.v.driverId, title: 'New assignment', message: `Respond to ${incidentCode(incident.number)}: ${incident.address}` });
    }

    const updated = await prisma.incident.update({
      where: { id: incident.id },
      data: {
        status: incident.status === 'REPORTED' ? 'DISPATCHED' : incident.status,
        dispatchedAt: incident.dispatchedAt ?? new Date(),
        assignedDispatcherId: actor.id ?? undefined,
      },
    });
    broadcast(EVENTS.INCIDENT_UPDATED, { id: updated.id, code: incidentCode(updated.number), status: updated.status, severity: updated.severity, dispatchedAt: updated.dispatchedAt });
    return results;
  },

  async get(id: string) {
    const d = await dispatchRepository.findById(id);
    if (!d) throw notFound('Dispatch');
    return dispatchDTO(d);
  },

  async list(active?: boolean) {
    const rows = active ? await dispatchRepository.active() : await dispatchRepository.list();
    return rows.map(dispatchDTO);
  },

  async advance(dispatchId: string, action: DispatchAction, actor: Actor, opts: { driverUserId?: string } = {}) {
    const d = await dispatchRepository.findById(dispatchId);
    if (!d) throw notFound('Dispatch');
    if (opts.driverUserId && d.vehicle.driverId !== opts.driverUserId) throw forbidden('This assignment belongs to another driver');
    const wrong = (need: string) => new AppError(409, 'INVALID_DISPATCH_STATE', `Cannot ${action}: assignment is ${d.status}, expected ${need}`);
    const now = new Date();

    if (action === 'accept') {
      if (d.status !== 'DISPATCHED') throw wrong('DISPATCHED');
      if (!d.acceptedAt) await prisma.dispatch.update({ where: { id: d.id }, data: { acceptedAt: now } });
    } else if (action === 'start') {
      if (d.status !== 'DISPATCHED') throw wrong('DISPATCHED');
      await vehicleService.changeStatus(d.vehicleId, 'EN_ROUTE', actor, { speed: 45 });
      await prisma.dispatch.update({ where: { id: d.id }, data: { status: 'EN_ROUTE', startedAt: now, acceptedAt: d.acceptedAt ?? now } });
      if (d.route) trackingService.register(d.id, d.vehicleId, d.route.points as any);
    } else if (action === 'arrive') {
      if (d.status !== 'EN_ROUTE') throw wrong('EN_ROUTE');
      await vehicleService.changeStatus(d.vehicleId, 'ARRIVED', actor, { speed: 0 });
      trackingService.unregister(d.id);
      await prisma.dispatch.update({ where: { id: d.id }, data: { status: 'ARRIVED', arrivedAt: now } });
      const inc = await prisma.incident.findUnique({ where: { id: d.incidentId } });
      if (inc && inc.status === 'DISPATCHED') {
        await prisma.incident.update({ where: { id: inc.id }, data: { status: 'ON_SCENE', arrivedAt: inc.arrivedAt ?? now } });
        broadcast(EVENTS.INCIDENT_UPDATED, { id: inc.id, code: incidentCode(inc.number), status: 'ON_SCENE', severity: inc.severity });
      }
      const responseMin = (now.getTime() - d.incident.createdAt.getTime()) / 60000;
      await prisma.incidentHistory.create({ data: { incidentId: d.incidentId, action: 'VEHICLE_ARRIVED', newValue: { vehicle: d.vehicle.code, responseMinutes: +responseMin.toFixed(1) } as any, userId: actor.id, userName: actor.name } });
      broadcast(EVENTS.VEHICLE_ARRIVED, { dispatchId: d.id, incidentId: d.incidentId, vehicleId: d.vehicleId, vehicleCode: d.vehicle.code, responseMinutes: +responseMin.toFixed(1) });
      await notificationService.create({ type: 'VEHICLE_ARRIVED', severity: 'MEDIUM', incidentId: d.incidentId, title: `${d.vehicle.code} arrived`, message: `On scene at ${incidentCode(d.incident.number)} after ${responseMin.toFixed(1)} min.` });
    } else {
      if (d.status !== 'ARRIVED') throw wrong('ARRIVED');
      await vehicleService.changeStatus(d.vehicleId, 'RETURNING', actor, { currentIncidentId: null });
      await prisma.dispatch.update({ where: { id: d.id }, data: { status: 'COMPLETED', completedAt: now } });
      const remaining = await dispatchRepository.activeForIncident(d.incidentId);
      if (remaining.length === 0) {
        const inc = await prisma.incident.update({
          where: { id: d.incidentId }, data: { status: 'RESOLVED', resolvedAt: now },
          include: { dispatches: true },
        });
        await prisma.incidentHistory.create({ data: { incidentId: inc.id, action: 'RESOLVED', userId: actor.id, userName: actor.name } });
        await auditService.log(actor, 'Incident resolved', 'Incident', inc.id, { status: 'ON_SCENE' }, { status: 'RESOLVED' });
        broadcast(EVENTS.INCIDENT_RESOLVED, { id: inc.id, code: incidentCode(inc.number), status: 'RESOLVED', resolvedAt: now });
        await notificationService.create({ type: 'INCIDENT_RESOLVED', severity: 'LOW', incidentId: inc.id, title: `${incidentCode(inc.number)} resolved`, message: 'All responding vehicles have completed their assignments.' });
        broadcast(EVENTS.ANALYTICS_UPDATED, { reason: 'INCIDENT_RESOLVED' });
      }
    }
    const fresh = await dispatchRepository.findById(dispatchId);
    const dto = dispatchDTO(fresh);
    broadcast(EVENTS.INCIDENT_UPDATED, { id: d.incidentId, dispatch: dto });
    return dto;
  },

  async cancel(dispatchId: string, reason: string | undefined, actor: Actor) {
    const d = await dispatchRepository.findById(dispatchId);
    if (!d) throw notFound('Dispatch');
    if (!(ACTIVE_DISPATCH as readonly string[]).includes(d.status)) throw new AppError(409, 'INVALID_DISPATCH_STATE', `Dispatch is already ${d.status}`);
    await this.cancelOne(d, reason, actor);
    const remaining = await dispatchRepository.activeForIncident(d.incidentId);
    if (remaining.length === 0 && ['DISPATCHED', 'ON_SCENE'].includes(d.incident.status)) {
      await prisma.incident.update({ where: { id: d.incidentId }, data: { status: 'REPORTED' } });
      broadcast(EVENTS.INCIDENT_UPDATED, { id: d.incidentId, code: incidentCode(d.incident.number), status: 'REPORTED' });
    }
    return dispatchDTO(await dispatchRepository.findById(dispatchId));
  },

  async cancelOne(d: any, reason: string | undefined, actor: Actor) {
    const back: Record<string, VehicleStatus> = { DISPATCHED: 'AVAILABLE', EN_ROUTE: 'RETURNING', ARRIVED: 'RETURNING' };
    await vehicleService.changeStatus(d.vehicleId, back[d.status], actor, { currentIncidentId: null });
    trackingService.unregister(d.id);
    await prisma.dispatch.update({ where: { id: d.id }, data: { status: 'CANCELLED', completedAt: new Date() } });
    await prisma.incidentHistory.create({ data: { incidentId: d.incidentId, action: 'DISPATCH_CANCELLED', newValue: { vehicle: d.vehicle.code } as any, reason: reason ?? null, userId: actor.id, userName: actor.name } });
    await auditService.log(actor, 'Dispatch cancelled', 'Dispatch', d.id, { status: d.status }, { status: 'CANCELLED', reason });
    broadcast(EVENTS.INCIDENT_UPDATED, { id: d.incidentId, dispatchCancelled: d.id });
  },

  /** Frees every active vehicle when an incident is closed or deleted. */
  async releaseIncident(incidentId: string, actor: Actor = SYSTEM_ACTOR) {
    for (const d of await dispatchRepository.activeForIncident(incidentId)) await this.cancelOne(d, 'Incident closed', actor);
  },
};
