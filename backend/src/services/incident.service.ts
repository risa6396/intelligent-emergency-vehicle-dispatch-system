import { prisma } from '../config/prisma';
import { Severity } from '../algorithms/dispatch/DispatchEngine';
import { IncidentType, deriveNeed } from '../algorithms/dispatch/requirements';
import { incidentDTO, incidentInclude } from '../dto/mappers';
import { AppError, notFound } from '../errors/AppError';
import { incidentRepository } from '../repositories/incident.repository';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor, auditService } from './audit.service';
import { notificationService } from './notification.service';
import { dispatchService } from './dispatch.service';

const OPEN_STATUSES = ['REPORTED', 'DISPATCHED', 'ON_SCENE'] as const;

export const incidentService = {
  async list(f: { status?: string; type?: string; severity?: string; active?: string }) {
    const where: any = {};
    if (f.status) where.status = f.status;
    if (f.type) where.type = f.type;
    if (f.severity) where.severity = f.severity;
    if (f.active === 'true') where.status = { in: [...OPEN_STATUSES] };
    if (f.active === 'false') where.status = { in: ['RESOLVED', 'CANCELLED'] };
    return (await incidentRepository.list(where)).map(incidentDTO);
  },

  async get(id: string) {
    const i = await incidentRepository.findById(id);
    if (!i) throw notFound('Incident');
    return { ...incidentDTO(i), history: await incidentRepository.history(id) };
  },

  /** Analyses priority, derives the service/capability needs and stores the incident. */
  async create(body: any, actor: Actor, opts: { simulated?: boolean } = {}) {
    const type = body.type as IncidentType;
    const people = body.peopleAffected ?? 0;
    const probe = deriveNeed(type, 'MEDIUM', people);
    const suggested = probe.suggestedSeverity;
    const severity = (body.severity ?? suggested) as Severity;
    const need = deriveNeed(type, severity, people);
    // Dispatcher-supplied requirements win over derived ones for the primary slot.
    const requirements = need.requirements.map((r, i) =>
      i === 0 && (body.requiredService || body.requiredCapabilities)
        ? { ...r, service: body.requiredService ?? r.service, capabilities: body.requiredCapabilities ?? r.capabilities }
        : r,
    );
    const incident = await prisma.incident.create({
      data: {
        type, description: body.description, severity, originalSeverity: suggested,
        lat: body.lat, lon: body.lon, address: body.address, peopleAffected: people,
        requiredService: requirements[0].service, requiredCapabilities: requirements[0].capabilities,
        requirements: requirements as any,
        verifiedAt: new Date(),
        createdById: actor.id, simulated: opts.simulated ?? false,
        history: {
          create: [
            { action: 'CREATED', newValue: { severity, suggested, requirements } as any, userId: actor.id, userName: actor.name },
            ...(severity !== suggested
              ? [{ action: 'PRIORITY_OVERRIDDEN', oldValue: { severity: suggested } as any, newValue: { severity } as any, reason: body.severityReason ?? null, userId: actor.id, userName: actor.name }]
              : []),
          ],
        },
      },
      include: incidentInclude,
    });
    const dto = incidentDTO(incident);
    await auditService.log(actor, 'Incident created', 'Incident', incident.id, null, { code: dto.code, type, severity });
    broadcast(EVENTS.INCIDENT_CREATED, dto);
    if (severity === 'CRITICAL') {
      broadcast(EVENTS.CRITICAL_ALERT, { incidentId: incident.id, code: dto.code, type, address: dto.address });
      await notificationService.create({
        type: 'CRITICAL_INCIDENT', severity: 'CRITICAL', incidentId: incident.id,
        title: `Critical incident ${dto.code}`, message: `${type} at ${dto.address}. ${people} people affected.`,
      });
    }
    return dto;
  },

  async update(id: string, body: any, actor: Actor) {
    const existing = await prisma.incident.findUnique({ where: { id } });
    if (!existing) throw notFound('Incident');
    if (['RESOLVED', 'CANCELLED'].includes(existing.status) && body.status !== existing.status)
      throw new AppError(409, 'INCIDENT_CLOSED', 'This incident is already closed');

    const data: any = {};
    const history: any[] = [];
    if (body.severity && body.severity !== existing.severity) {
      data.severity = body.severity;
      history.push({ action: 'PRIORITY_CHANGED', oldValue: { severity: existing.severity }, newValue: { severity: body.severity }, reason: body.reason ?? null, userId: actor.id, userName: actor.name });
    }
    if (body.description) data.description = body.description;
    if (body.peopleAffected !== undefined) data.peopleAffected = body.peopleAffected;
    if (body.status && body.status !== existing.status) {
      if (['RESOLVED', 'CANCELLED'].includes(body.status)) await dispatchService.releaseIncident(id, actor);
      data.status = body.status;
      if (body.status === 'RESOLVED') data.resolvedAt = new Date();
      history.push({ action: `STATUS_${body.status}`, oldValue: { status: existing.status }, newValue: { status: body.status }, reason: body.reason ?? null, userId: actor.id, userName: actor.name });
    }
    const updated = await prisma.incident.update({
      where: { id },
      data: { ...data, ...(history.length ? { history: { create: history } } : {}) },
      include: incidentInclude,
    });
    const dto = incidentDTO(updated);
    await auditService.log(actor, body.severity && body.severity !== existing.severity ? 'Priority changed' : 'Incident updated', 'Incident', id,
      { severity: existing.severity, status: existing.status }, { severity: updated.severity, status: updated.status });
    broadcast(EVENTS.INCIDENT_UPDATED, dto);
    if (data.status === 'RESOLVED') broadcast(EVENTS.INCIDENT_RESOLVED, dto);
    return dto;
  },

  async remove(id: string, actor: Actor) {
    const i = await prisma.incident.findUnique({ where: { id } });
    if (!i) throw notFound('Incident');
    await dispatchService.releaseIncident(id, actor);
    await prisma.incident.delete({ where: { id } });
    await auditService.log(actor, 'Incident deleted', 'Incident', id, { number: i.number }, null);
  },
};
