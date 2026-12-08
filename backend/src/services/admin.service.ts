import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { AppError, notFound } from '../errors/AppError';
import { configRepository } from '../repositories/config.repository';
import { Actor, auditService } from './audit.service';

const userSelect = { id: true, email: true, name: true, role: true, active: true, createdAt: true, vehicle: { select: { id: true, code: true } } } as const;

export const userService = {
  list: () => prisma.user.findMany({ select: userSelect, orderBy: { name: 'asc' } }),

  async create(body: any, actor: Actor) {
    const u = await prisma.user.create({
      data: { email: body.email.toLowerCase(), name: body.name, role: body.role, active: body.active, passwordHash: await bcrypt.hash(body.password, 10) },
      select: userSelect,
    });
    await auditService.log(actor, 'User created', 'User', u.id, null, { email: u.email, role: u.role });
    return u;
  },

  async update(id: string, body: any, actor: Actor) {
    const before = await prisma.user.findUnique({ where: { id } });
    if (!before) throw notFound('User');
    if (id === actor.id && (body.active === false || (body.role && body.role !== before.role)))
      throw new AppError(409, 'SELF_LOCKOUT', 'You cannot deactivate your own account or change your own role');
    const { password, ...rest } = body;
    const u = await prisma.user.update({
      where: { id }, select: userSelect,
      data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
    });
    await auditService.log(actor, 'User updated', 'User', id, { role: before.role, active: before.active }, { role: u.role, active: u.active });
    return u;
  },

  async deactivate(id: string, actor: Actor) {
    return this.update(id, { active: false }, actor);
  },
};

export const stationService = {
  list: () => prisma.station.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { vehicles: true } } } }),

  async create(body: any, actor: Actor) {
    const s = await prisma.station.create({ data: body });
    await auditService.log(actor, 'Station created', 'Station', s.id, null, body);
    return s;
  },
  async update(id: string, body: any, actor: Actor) {
    const s = await prisma.station.update({ where: { id }, data: body });
    await auditService.log(actor, 'Station updated', 'Station', id, null, body);
    return s;
  },
  async remove(id: string, actor: Actor) {
    const count = await prisma.vehicle.count({ where: { stationId: id } });
    if (count) throw new AppError(409, 'STATION_HAS_VEHICLES', `This station still has ${count} vehicle${count > 1 ? 's' : ''}. Move them first.`);
    await prisma.station.delete({ where: { id } });
    await auditService.log(actor, 'Station removed', 'Station', id);
  },
};

export const configService = {
  get: () => configRepository.get(),
  async update(body: any, actor: Actor) {
    const sum = body.distanceWeight + body.etaWeight + body.capabilityWeight + body.trafficWeight + body.workloadWeight;
    if (sum <= 0) throw new AppError(400, 'INVALID_WEIGHTS', 'At least one dispatch weight must be greater than zero');
    const before = await configRepository.get();
    const after = await prisma.dispatchConfiguration.update({ where: { id: 1 }, data: body });
    await auditService.log(actor, 'Dispatch configuration changed', 'DispatchConfiguration', '1', before, after);
    return after;
  },
};

export const capabilityService = {
  list: () => prisma.capability.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
};

export const auditQueryService = {
  async list(q: { search?: string; entity?: string; action?: string; from?: string; to?: string; page: number; pageSize: number }) {
    const where: any = {};
    if (q.entity) where.entity = q.entity;
    if (q.action) where.action = { contains: q.action, mode: 'insensitive' };
    if (q.search)
      where.OR = [
        { action: { contains: q.search, mode: 'insensitive' } },
        { userName: { contains: q.search, mode: 'insensitive' } },
        { entityId: { contains: q.search } },
        { entity: { contains: q.search, mode: 'insensitive' } },
      ];
    if (q.from || q.to) where.createdAt = { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(`${q.to}T23:59:59.999Z`) } : {}) };
    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize, pages: Math.max(1, Math.ceil(total / q.pageSize)) };
  },
};
