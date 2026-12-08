import { prisma } from '../config/prisma';
import { IncidentType } from '../algorithms/dispatch/requirements';
import { configRepository } from '../repositories/config.repository';
import { TRAFFIC_FACTORS, TrafficLevel } from '../utils/traffic';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor } from './audit.service';
import { dispatchService } from './dispatch.service';
import { incidentService } from './incident.service';
import { notificationService } from './notification.service';
import { roadService } from './road.service';
import { routeService } from './route.service';
import { loadSpatialIndex } from './spatialIndex.service';
import { trackingService } from './tracking.service';

const SIM_ACTOR: Actor = { id: null, name: 'Simulation' };

const TEMPLATES: { type: IncidentType; weight: number; people: [number, number]; text: string[] }[] = [
  { type: 'CARDIAC', weight: 2, people: [1, 1], text: ['Adult collapsed, not breathing', 'Chest pain, patient losing consciousness'] },
  { type: 'ACCIDENT', weight: 3, people: [1, 4], text: ['Two-vehicle collision with injuries', 'Motorcycle and car collision'] },
  { type: 'FIRE', weight: 2, people: [0, 5], text: ['Smoke from apartment building', 'Warehouse fire reported by passers-by'] },
  { type: 'MEDICAL', weight: 3, people: [1, 3], text: ['Fall with suspected fracture', 'Severe allergic reaction'] },
  { type: 'POLICE', weight: 2, people: [0, 2], text: ['Public disturbance', 'Suspected break-in in progress'] },
  { type: 'RESCUE', weight: 1, people: [1, 3], text: ['Person trapped in lift', 'Vehicle stuck in drain'] },
  { type: 'DISASTER', weight: 0.3, people: [4, 15], text: ['Wall collapse at construction site'] },
];

const state = { running: false, paused: false, startedAt: null as string | null, incidentsGenerated: 0, ticks: 0 };
let timer: NodeJS.Timeout | null = null;
const blocked = new Map<string, number>();
let nodeCache: { id: string; name: string; lat: number; lon: number }[] = [];

const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const rand = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const emitState = () => broadcast(EVENTS.SIMULATION_STATE, { ...state });

async function generateIncident() {
  if (!nodeCache.length) nodeCache = await prisma.roadNode.findMany();
  const total = TEMPLATES.reduce((s, t) => s + t.weight, 0);
  let roll = Math.random() * total;
  const t = TEMPLATES.find((x) => (roll -= x.weight) < 0) ?? TEMPLATES[0];
  const node = pick(nodeCache);
  const incident = await incidentService.create(
    {
      type: t.type, description: pick(t.text), peopleAffected: rand(...t.people),
      lat: node.lat + (Math.random() - 0.5) * 0.003, lon: node.lon + (Math.random() - 0.5) * 0.003,
      address: `Near ${node.name}`,
    },
    SIM_ACTOR, { simulated: true },
  );
  state.incidentsGenerated++;
  const cfg = await configRepository.get();
  if (!cfg.autoDispatch) return;
  try {
    const rec = await dispatchService.recommend(incident.id);
    const assignments = rec.requirements.flatMap((r) => r.recommendedIds).map((vehicleId) => ({ vehicleId }));
    if (!assignments.length) throw new Error('No suitable vehicle available');
    await dispatchService.confirm({ incidentId: incident.id, assignments }, SIM_ACTOR);
  } catch (e) {
    await notificationService.create({ type: 'VEHICLE_UNAVAILABLE', severity: 'HIGH', incidentId: incident.id, title: `No vehicle for ${incident.code}`, message: (e as Error).message });
  }
}

async function autoDrive() {
  const now = Date.now();
  const rows = await prisma.dispatch.findMany({ where: { status: { in: ['DISPATCHED', 'ARRIVED'] } }, select: { id: true, status: true, dispatchedAt: true, arrivedAt: true, incident: { select: { simulated: true } } } });
  for (const d of rows) {
    if (!d.incident.simulated) continue; // leave real incidents to real drivers
    try {
      if (d.status === 'DISPATCHED' && now - d.dispatchedAt.getTime() > 4000) await dispatchService.advance(d.id, 'start', SIM_ACTOR);
      if (d.status === 'ARRIVED' && d.arrivedAt && now - d.arrivedAt.getTime() > 8000) await dispatchService.advance(d.id, 'complete', SIM_ACTOR);
    } catch (e) {
      console.error('simulation auto-drive failed', (e as Error).message);
    }
  }
}

async function randomTraffic() {
  const segs = await prisma.roadSegment.findMany({ where: { status: 'OPEN' }, select: { id: true } });
  if (!segs.length) return;
  const level = pick<TrafficLevel>(['LOW', 'MODERATE', 'MODERATE', 'HIGH', 'SEVERE']);
  await roadService.setTraffic(pick(segs).id, level, TRAFFIC_FACTORS[level], SIM_ACTOR);
}

async function randomBlock() {
  if (blocked.size >= 2) return;
  const segs = await prisma.roadSegment.findMany({ where: { status: 'OPEN' }, select: { id: true } });
  if (!segs.length) return;
  const s = pick(segs);
  await roadService.setStatus(s.id, 'BLOCKED', SIM_ACTOR);
  blocked.set(s.id, Date.now() + 60_000);
}

async function tick() {
  state.ticks++;
  const cfg = await configRepository.get();
  await autoDrive();
  for (const [id, until] of blocked) if (Date.now() > until) { blocked.delete(id); await roadService.setStatus(id, 'OPEN', SIM_ACTOR); }
  if (state.ticks % cfg.simulationIntervalSec === 0) {
    const open = await prisma.incident.count({ where: { simulated: true, status: { in: ['REPORTED', 'DISPATCHED', 'ON_SCENE'] } } });
    if (open < 8) await generateIncident();
  }
  if (state.ticks % 45 === 0) await randomTraffic();
  if (state.ticks % 90 === 0) await randomBlock();
}

export const simulationService = {
  status: () => ({ ...state, demoRunning: false }),

  async start() {
    if (state.running) return { ...state };
    const cfg = await configRepository.get();
    state.running = true;
    state.paused = false;
    state.startedAt ??= new Date().toISOString();
    trackingService.acquire('simulation', cfg.simulationSpeed);
    timer = setInterval(() => void tick().catch((e) => console.error('simulation tick failed', e)), 1000);
    emitState();
    await generateIncident();
    return { ...state };
  },

  pause() {
    if (timer) clearInterval(timer);
    timer = null;
    trackingService.release('simulation');
    state.running = false;
    state.paused = true;
    emitState();
    return { ...state };
  },

  /** Cancels simulated incidents, returns every vehicle to its station and clears roadworks and traffic. */
  async reset(actor: Actor = SIM_ACTOR) {
    this.pause();
    state.paused = false;
    state.startedAt = null;
    state.incidentsGenerated = 0;
    state.ticks = 0;
    blocked.clear();
    trackingService.clear();
    const open = await prisma.incident.findMany({ where: { simulated: true, status: { in: ['REPORTED', 'DISPATCHED', 'ON_SCENE'] } } });
    for (const i of open) {
      await dispatchService.releaseIncident(i.id, actor);
      await prisma.incident.update({ where: { id: i.id }, data: { status: 'CANCELLED' } });
    }
    const vehicles = await prisma.vehicle.findMany({ where: { status: { in: ['DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'RETURNING'] } }, include: { station: true } });
    for (const v of vehicles)
      await prisma.vehicle.update({ where: { id: v.id }, data: { status: 'AVAILABLE', lat: v.station.lat, lon: v.station.lon, speed: 0, currentIncidentId: null } });
    await prisma.roadSegment.updateMany({ data: { status: 'OPEN', trafficLevel: 'LOW', trafficFactor: 1 } });
    routeService.invalidate();
    await loadSpatialIndex();
    broadcast(EVENTS.ROAD_UPDATED, { reset: true });
    broadcast(EVENTS.INCIDENT_UPDATED, { reset: true });
    broadcast(EVENTS.VEHICLE_STATUS_CHANGED, { reset: true });
    emitState();
    return { ...state };
  },
};
