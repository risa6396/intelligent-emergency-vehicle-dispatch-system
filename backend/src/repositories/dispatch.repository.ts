import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { dispatchInclude } from '../dto/mappers';

export const ACTIVE_DISPATCH = ['DISPATCHED', 'EN_ROUTE', 'ARRIVED'] as const;

export const dispatchRepository = {
  findById: (id: string) => prisma.dispatch.findUnique({ where: { id }, include: dispatchInclude }),
  list: (where: Prisma.DispatchWhereInput = {}, take = 200) =>
    prisma.dispatch.findMany({ where, include: dispatchInclude, orderBy: { dispatchedAt: 'desc' }, take }),
  active: () => prisma.dispatch.findMany({ where: { status: { in: [...ACTIVE_DISPATCH] } }, include: dispatchInclude, orderBy: { dispatchedAt: 'asc' } }),
  activeForIncident: (incidentId: string) =>
    prisma.dispatch.findMany({ where: { incidentId, status: { in: [...ACTIVE_DISPATCH] } }, include: dispatchInclude }),
  activeForVehicle: (vehicleId: string) =>
    prisma.dispatch.findFirst({ where: { vehicleId, status: { in: [...ACTIVE_DISPATCH] } }, include: dispatchInclude, orderBy: { dispatchedAt: 'desc' } }),
  /** Assignments handled by each vehicle since `since` (workload signal for scoring). */
  recentCounts: async (vehicleIds: string[], since: Date) => {
    const rows = await prisma.dispatch.groupBy({
      by: ['vehicleId'],
      where: { vehicleId: { in: vehicleIds }, dispatchedAt: { gte: since }, status: { not: 'CANCELLED' } },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.vehicleId, r._count._all]));
  },
};
