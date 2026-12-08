import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { vehicleInclude } from '../dto/mappers';

export const vehicleRepository = {
  list: (where: Prisma.VehicleWhereInput = {}) => prisma.vehicle.findMany({ where, include: vehicleInclude, orderBy: { code: 'asc' } }),
  findById: (id: string) => prisma.vehicle.findUnique({ where: { id }, include: vehicleInclude }),
  findByDriver: (driverId: string) => prisma.vehicle.findUnique({ where: { driverId }, include: vehicleInclude }),
  findManyByIds: (ids: string[]) => prisma.vehicle.findMany({ where: { id: { in: ids } }, include: vehicleInclude }),
  coordinates: () => prisma.vehicle.findMany({ select: { id: true, lat: true, lon: true, type: true, status: true } }),
  delete: (id: string) => prisma.vehicle.delete({ where: { id } }),
};
