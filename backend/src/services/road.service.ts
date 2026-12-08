import { prisma } from '../config/prisma';
import { haversineKm } from '../algorithms/routing/geo';
import { badRequest, notFound } from '../errors/AppError';
import { dispatchRepository } from '../repositories/dispatch.repository';
import { roadRepository } from '../repositories/road.repository';
import { TRAFFIC_FACTORS, TrafficLevel } from '../utils/traffic';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor, auditService } from './audit.service';
import { notificationService } from './notification.service';
import { routeService } from './route.service';
import { trackingService } from './tracking.service';

export const roadService = {
  async network() {
    const [nodes, segments] = await Promise.all([roadRepository.nodes(), roadRepository.segments()]);
    return { nodes, segments };
  },

  async setStatus(id: string, status: 'OPEN' | 'BLOCKED', actor: Actor) {
    const before = await roadRepository.segment(id);
    if (!before) throw notFound('Road segment');
    const seg = await prisma.roadSegment.update({ where: { id }, data: { status } });
    routeService.invalidate();
    await auditService.log(actor, status === 'BLOCKED' ? 'Road blocked' : 'Road reopened', 'RoadSegment', id, { status: before.status }, { status });
    broadcast(status === 'BLOCKED' ? EVENTS.ROAD_BLOCKED : EVENTS.ROAD_UPDATED, seg);
    let rerouted: Awaited<ReturnType<typeof roadService.rerouteAffected>> = [];
    if (status === 'BLOCKED') {
      await notificationService.create({ type: 'ROUTE_BLOCKED', severity: 'HIGH', title: 'Road blocked', message: `${seg.name} is closed to traffic.` });
      rerouted = await this.rerouteAffected(id, 'ROAD_BLOCKED');
    }
    return { segment: seg, rerouted };
  },

  async setTraffic(id: string, level: TrafficLevel, factor: number | undefined, actor: Actor) {
    const before = await roadRepository.segment(id);
    if (!before) throw notFound('Road segment');
    const f = factor ?? TRAFFIC_FACTORS[level];
    const seg = await prisma.roadSegment.update({ where: { id }, data: { trafficLevel: level, trafficFactor: f } });
    await prisma.trafficCondition.create({ data: { segmentId: id, level, factor: f, setById: actor.id } });
    routeService.invalidate();
    await auditService.log(actor, 'Traffic changed', 'RoadSegment', id, { level: before.trafficLevel, factor: before.trafficFactor }, { level, factor: f });
    broadcast(EVENTS.ROAD_UPDATED, seg);
    const rerouted = await this.rerouteAffected(id, 'TRAFFIC_CHANGED');
    return { segment: seg, rerouted };
  },

  async createNode(body: { name: string; lat: number; lon: number }, actor: Actor) {
    const n = await prisma.roadNode.create({ data: body });
    routeService.invalidate();
    await auditService.log(actor, 'Road node created', 'RoadNode', n.id, null, body);
    return n;
  },

  async createSegment(body: any, actor: Actor) {
    const [a, b] = await Promise.all([prisma.roadNode.findUnique({ where: { id: body.sourceId } }), prisma.roadNode.findUnique({ where: { id: body.destId } })]);
    if (!a || !b) throw notFound('Road node');
    if (a.id === b.id) throw badRequest('INVALID_SEGMENT', 'A road cannot start and end at the same node');
    const distanceKm = Math.max(body.distanceKm ?? 0, haversineKm(a, b)); // never shorter than the straight line
    const s = await prisma.roadSegment.create({
      data: { name: body.name, sourceId: a.id, destId: b.id, distanceKm, speedLimitKmh: body.speedLimitKmh, baseTimeMin: (distanceKm / body.speedLimitKmh) * 60, bidirectional: body.bidirectional },
    });
    routeService.invalidate();
    await auditService.log(actor, 'Road segment created', 'RoadSegment', s.id, null, { name: s.name });
    broadcast(EVENTS.ROAD_UPDATED, s);
    return s;
  },

  async updateSegment(id: string, body: { name?: string; speedLimitKmh?: number }, actor: Actor) {
    const before = await roadRepository.segment(id);
    if (!before) throw notFound('Road segment');
    const speed = body.speedLimitKmh ?? before.speedLimitKmh;
    const s = await prisma.roadSegment.update({ where: { id }, data: { ...body, baseTimeMin: (before.distanceKm / speed) * 60 } });
    routeService.invalidate();
    await auditService.log(actor, 'Road segment updated', 'RoadSegment', id, { speedLimitKmh: before.speedLimitKmh }, { speedLimitKmh: speed });
    broadcast(EVENTS.ROAD_UPDATED, s);
    return s;
  },

  /**
   * Re-plans every pending or moving dispatch whose route uses the changed segment, starting from the
   * vehicle's current position, then tells dispatchers through ROUTE_RECALCULATED.
   */
  async rerouteAffected(segmentId: string, reason: 'ROAD_BLOCKED' | 'TRAFFIC_CHANGED') {
    const active = (await dispatchRepository.active()).filter((d) => d.status !== 'ARRIVED' && d.route?.segmentIds.includes(segmentId));
    const out: { dispatchId: string; success: boolean; changed: boolean }[] = [];
    for (const d of active) {
      const route = await routeService.tryCalculate(d.vehicle, d.incident, 'A_STAR');
      if (!route) {
        out.push({ dispatchId: d.id, success: false, changed: false });
        await notificationService.create({ type: 'ROUTE_BLOCKED', severity: 'CRITICAL', incidentId: d.incidentId, title: `No route for ${d.vehicle.code}`, message: 'Every road to the incident is closed. Reassign or wait for a road to reopen.' });
        continue;
      }
      const changed = route.segmentIds.join() !== d.route!.segmentIds.join();
      const previousEta = d.etaMinutes;
      await prisma.route.update({
        where: { dispatchId: d.id },
        data: { algorithm: route.algorithm, distanceKm: route.distanceKm, etaMinutes: route.etaMinutes, nodeIds: route.nodeIds, segmentIds: route.segmentIds, points: route.points as any, version: { increment: 1 } },
      });
      await prisma.dispatch.update({ where: { id: d.id }, data: { etaMinutes: route.etaMinutes, distanceKm: route.distanceKm } });
      if (d.status === 'EN_ROUTE') trackingService.register(d.id, d.vehicleId, route.points);
      out.push({ dispatchId: d.id, success: true, changed });
      broadcast(EVENTS.ROUTE_RECALCULATED, {
        dispatchId: d.id, incidentId: d.incidentId, vehicleId: d.vehicleId, vehicleCode: d.vehicle.code, reason, changed,
        previousEtaMinutes: previousEta, route: { algorithm: route.algorithm, distanceKm: route.distanceKm, etaMinutes: route.etaMinutes, points: route.points },
      });
      if (changed || reason === 'ROAD_BLOCKED')
        await notificationService.create({
          type: 'ROUTE_RECALCULATED', severity: 'MEDIUM', incidentId: d.incidentId, title: `${d.vehicle.code} rerouted`,
          message: `New ETA ${Math.round(route.etaMinutes)} min (was ${Math.round(previousEta)}).`,
        });
    }
    return out;
  },
};
