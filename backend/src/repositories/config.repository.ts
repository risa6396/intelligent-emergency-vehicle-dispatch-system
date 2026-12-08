import { prisma } from '../config/prisma';

export const configRepository = {
  get: () => prisma.dispatchConfiguration.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
};
