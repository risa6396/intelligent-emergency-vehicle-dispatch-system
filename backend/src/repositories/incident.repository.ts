import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { incidentInclude } from '../dto/mappers';

export const incidentRepository = {
  list: (where: Prisma.IncidentWhereInput = {}) => prisma.incident.findMany({ where, include: incidentInclude, orderBy: { createdAt: 'desc' }, take: 500 }),
  findById: (id: string) => prisma.incident.findUnique({ where: { id }, include: incidentInclude }),
  history: (incidentId: string) => prisma.incidentHistory.findMany({ where: { incidentId }, orderBy: { createdAt: 'asc' } }),
};
