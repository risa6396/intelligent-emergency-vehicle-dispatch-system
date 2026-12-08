import { prisma } from '../config/prisma';

export const roadRepository = {
  nodes: () => prisma.roadNode.findMany({ orderBy: { name: 'asc' } }),
  segments: () => prisma.roadSegment.findMany({ orderBy: { name: 'asc' } }),
  segment: (id: string) => prisma.roadSegment.findUnique({ where: { id } }),
};
