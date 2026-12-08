import { prisma } from '../config/prisma';
import { configRepository } from '../repositories/config.repository';
import { EVENTS } from '../websocket/events';
import { broadcast, emitToUser } from '../websocket/socket';

type NotificationType =
  | 'CRITICAL_INCIDENT' | 'DISPATCH_CONFIRMED' | 'VEHICLE_UNAVAILABLE' | 'ROUTE_BLOCKED'
  | 'ROUTE_RECALCULATED' | 'VEHICLE_ARRIVED' | 'INCIDENT_RESOLVED' | 'DRIVER_DELAY' | 'SYSTEM';
type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';

export const notificationService = {
  async create(input: { type: NotificationType; title: string; message: string; severity?: Priority; incidentId?: string; userId?: string }) {
    const cfg = await configRepository.get();
    if (!cfg.notificationsEnabled) return null;
    const n = await prisma.notification.create({ data: { severity: 'MEDIUM', ...input } });
    if (input.userId) emitToUser(input.userId, EVENTS.NOTIFICATION_CREATED, n);
    else broadcast(EVENTS.NOTIFICATION_CREATED, n);
    return n;
  },

  /** Broadcast notifications plus the ones addressed to this user. */
  list: (userId: string) =>
    prisma.notification.findMany({ where: { OR: [{ userId: null }, { userId }] }, orderBy: { createdAt: 'desc' }, take: 100 }),

  async markRead(id: string) {
    return prisma.notification.update({ where: { id }, data: { read: true } });
  },
  async markAllRead(userId: string) {
    return prisma.notification.updateMany({ where: { OR: [{ userId: null }, { userId }], read: false }, data: { read: true } });
  },
};
