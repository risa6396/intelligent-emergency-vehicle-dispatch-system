import { prisma } from '../config/prisma';
import { VehicleStatus } from '../algorithms/dispatch/vehicleStateMachine';
import { dispatchDTO } from '../dto/mappers';
import { AppError, notFound } from '../errors/AppError';
import { dispatchRepository } from '../repositories/dispatch.repository';
import { vehicleRepository } from '../repositories/vehicle.repository';
import { vehicleDTO } from '../dto/mappers';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor, auditService } from './audit.service';
import { dispatchService } from './dispatch.service';
import { notificationService } from './notification.service';
import { vehicleService } from './vehicle.service';

async function myVehicle(userId: string) {
  const v = await vehicleRepository.findByDriver(userId);
  if (!v) throw new AppError(404, 'NO_VEHICLE', 'No vehicle is assigned to your account. Ask an administrator to assign one.');
  return v;
}

export const driverService = {
  async overview(userId: string) {
    const v = await myVehicle(userId);
    const d = await dispatchRepository.activeForVehicle(v.id);
    return { vehicle: vehicleDTO(v), assignment: d ? dispatchDTO(d) : null };
  },

  async act(userId: string, action: 'accept' | 'start' | 'arrive' | 'complete', actor: Actor) {
    const v = await myVehicle(userId);
    const d = await dispatchRepository.activeForVehicle(v.id);
    if (!d) throw new AppError(404, 'NO_ASSIGNMENT', 'You have no active assignment');
    return dispatchService.advance(d.id, action, actor, { driverUserId: userId });
  },

  async delay(userId: string, body: { minutes: number; reason: string }, actor: Actor) {
    const v = await myVehicle(userId);
    const d = await dispatchRepository.activeForVehicle(v.id);
    if (!d) throw new AppError(404, 'NO_ASSIGNMENT', 'You have no active assignment');
    const updated = await prisma.dispatch.update({ where: { id: d.id }, data: { delayMinutes: { increment: body.minutes } }, include: { vehicle: true, incident: true } });
    await auditService.log(actor, 'Emergency delay reported', 'Dispatch', d.id, null, body);
    await notificationService.create({
      type: 'DRIVER_DELAY', severity: 'HIGH', incidentId: d.incidentId,
      title: `${v.code} delayed ${body.minutes} min`, message: body.reason,
    });
    const dto = dispatchDTO(await dispatchRepository.findById(updated.id));
    broadcast(EVENTS.INCIDENT_UPDATED, { id: d.incidentId, dispatch: dto });
    return dto;
  },

  async setStatus(userId: string, status: VehicleStatus, actor: Actor) {
    const v = await myVehicle(userId);
    if (['DISPATCHED', 'EN_ROUTE', 'ARRIVED'].includes(status))
      throw new AppError(403, 'USE_ASSIGNMENT_ACTIONS', 'Use the assignment buttons to change status during a response');
    return vehicleService.changeStatus(v.id, status, actor);
  },

  async location(userId: string, p: { lat: number; lon: number; speed?: number; heading?: number }) {
    const v = await prisma.vehicle.findUnique({ where: { driverId: userId } });
    if (!v) throw notFound('Vehicle');
    return vehicleService.updateLocation(v.id, { lat: p.lat, lon: p.lon, speed: p.speed ?? 0, heading: p.heading ?? 0 });
  },
};
