import { prisma } from '../config/prisma';
import { VehicleStatus, assertTransition } from '../algorithms/dispatch/vehicleStateMachine';
import { vehicleDTO, vehicleInclude } from '../dto/mappers';
import { AppError, notFound } from '../errors/AppError';
import { vehicleRepository } from '../repositories/vehicle.repository';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor, auditService } from './audit.service';
import { spatialIndex } from './spatialIndex.service';

const lastHistory = new Map<string, number>();
const HISTORY_EVERY_MS = 10_000;

async function resolveCapabilityIds(codes: string[]) {
  const caps = await prisma.capability.findMany({ where: { code: { in: codes } } });
  const unknown = codes.filter((c) => !caps.find((x) => x.code === c));
  if (unknown.length) throw new AppError(400, 'UNKNOWN_CAPABILITY', `Unknown capability: ${unknown.join(', ')}`);
  return caps.map((c) => c.id);
}

export const vehicleService = {
  async list(filters: { type?: string; status?: string; stationId?: string } = {}) {
    const rows = await vehicleRepository.list(filters as any);
    return rows.map(vehicleDTO);
  },

  async get(id: string) {
    const v = await vehicleRepository.findById(id);
    if (!v) throw notFound('Vehicle');
    const history = await prisma.vehicleLocation.findMany({ where: { vehicleId: id }, orderBy: { recordedAt: 'desc' }, take: 50 });
    const dispatches = await prisma.dispatch.findMany({
      where: { vehicleId: id }, orderBy: { dispatchedAt: 'desc' }, take: 10,
      include: { incident: { select: { number: true, type: true, severity: true } } },
    });
    return { ...vehicleDTO(v), history, recentDispatches: dispatches };
  },

  async create(body: any, actor: Actor) {
    const { capabilityCodes, ...data } = body;
    const station = await prisma.station.findUnique({ where: { id: data.stationId } });
    if (!station) throw notFound('Station');
    const capIds = await resolveCapabilityIds(capabilityCodes ?? []);
    const v = await prisma.vehicle.create({
      data: {
        ...data,
        lat: data.lat ?? station.lat,
        lon: data.lon ?? station.lon,
        capabilities: { create: capIds.map((capabilityId) => ({ capabilityId })) },
      },
      include: vehicleInclude,
    });
    spatialIndex.upsert({ id: v.id, lat: v.lat, lon: v.lon, type: v.type, status: v.status });
    await auditService.log(actor, 'Vehicle created', 'Vehicle', v.id, null, { code: v.code, type: v.type });
    broadcast(EVENTS.VEHICLE_STATUS_CHANGED, vehicleDTO(v));
    return vehicleDTO(v);
  },

  async update(id: string, body: any, actor: Actor) {
    const existing = await vehicleRepository.findById(id);
    if (!existing) throw notFound('Vehicle');
    const { capabilityCodes, status, ...data } = body;
    if (status && status !== existing.status) assertTransition(existing.status as VehicleStatus, status);
    const capIds = capabilityCodes ? await resolveCapabilityIds(capabilityCodes) : null;
    const v = await prisma.vehicle.update({
      where: { id },
      data: {
        ...data,
        ...(status ? { status } : {}),
        ...(capIds ? { capabilities: { deleteMany: {}, create: capIds.map((capabilityId) => ({ capabilityId })) } } : {}),
      },
      include: vehicleInclude,
    });
    spatialIndex.upsert({ id: v.id, lat: v.lat, lon: v.lon, type: v.type, status: v.status });
    const dto = vehicleDTO(v);
    await auditService.log(actor, status && status !== existing.status ? 'Vehicle status changed' : 'Vehicle updated', 'Vehicle', id,
      { status: existing.status, stationId: existing.stationId }, { status: v.status, stationId: v.stationId });
    broadcast(EVENTS.VEHICLE_STATUS_CHANGED, dto);
    return dto;
  },

  async remove(id: string, actor: Actor) {
    const v = await vehicleRepository.findById(id);
    if (!v) throw notFound('Vehicle');
    if (['DISPATCHED', 'EN_ROUTE', 'ARRIVED'].includes(v.status))
      throw new AppError(409, 'VEHICLE_BUSY', `Vehicle ${v.code} is on an active assignment and cannot be removed`);
    const hasHistory = await prisma.dispatch.count({ where: { vehicleId: id } });
    if (hasHistory) throw new AppError(409, 'VEHICLE_HAS_HISTORY', `Vehicle ${v.code} has dispatch history. Set it to OFFLINE instead of deleting it.`);
    await vehicleRepository.delete(id);
    spatialIndex.remove(id);
    await auditService.log(actor, 'Vehicle removed', 'Vehicle', id, { code: v.code }, null);
  },

  /** Validated status change. Updates the spatial index so the KD-Tree filters stay correct. */
  async changeStatus(id: string, to: VehicleStatus, actor: Actor, extra: Record<string, unknown> = {}) {
    const v = await vehicleRepository.findById(id);
    if (!v) throw notFound('Vehicle');
    if (v.status !== to) assertTransition(v.status as VehicleStatus, to);
    const updated = await prisma.vehicle.update({
      where: { id },
      data: { status: to, ...(to === 'AVAILABLE' || to === 'OFFLINE' ? { speed: 0 } : {}), ...extra },
      include: vehicleInclude,
    });
    spatialIndex.upsert({ id, lat: updated.lat, lon: updated.lon, type: updated.type, status: updated.status });
    const dto = vehicleDTO(updated);
    if (v.status !== to) {
      await auditService.log(actor, 'Vehicle status changed', 'Vehicle', id, { status: v.status }, { status: to });
      broadcast(EVENTS.VEHICLE_STATUS_CHANGED, dto);
    }
    return dto;
  },

  async updateLocation(id: string, p: { lat: number; lon: number; speed: number; heading: number }) {
    const v = await prisma.vehicle.update({
      where: { id },
      data: { lat: p.lat, lon: p.lon, speed: p.speed, heading: p.heading, lastLocationAt: new Date() },
      select: { id: true, code: true, type: true, status: true, lat: true, lon: true, speed: true, heading: true, lastLocationAt: true },
    });
    spatialIndex.upsert({ id, lat: v.lat, lon: v.lon, type: v.type, status: v.status });
    const now = Date.now();
    if (now - (lastHistory.get(id) ?? 0) > HISTORY_EVERY_MS) {
      lastHistory.set(id, now);
      await prisma.vehicleLocation.create({ data: { vehicleId: id, lat: p.lat, lon: p.lon, speed: p.speed, heading: p.heading } });
    }
    broadcast(EVENTS.VEHICLE_LOCATION_UPDATED, v);
    return v;
  },
};
