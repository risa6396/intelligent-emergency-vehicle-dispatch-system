import { prisma } from '../config/prisma';
import { haversineKm } from '../algorithms/routing/geo';
import { AppError } from '../errors/AppError';
import { configRepository } from '../repositories/config.repository';
import { EVENTS } from '../websocket/events';
import { broadcast } from '../websocket/socket';
import { Actor } from './audit.service';
import { analyticsService } from './analytics.service';
import { dispatchService } from './dispatch.service';
import { incidentService } from './incident.service';
import { roadService } from './road.service';
import { simulationService } from './simulation.service';
import { trackingService } from './tracking.service';

const TOTAL = 19;
let running = false;
let abort = false;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function step(n: number, title: string, detail: string, data?: unknown) {
  if (abort) throw new Error('Demo stopped');
  broadcast(EVENTS.DEMO_STEP, { step: n, total: TOTAL, title, detail, data, at: new Date().toISOString() });
}

async function waitFor(check: () => Promise<boolean>, timeoutMs: number, label: string) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (abort) throw new Error('Demo stopped');
    if (await check()) return;
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function chooseLocation() {
  const als = await prisma.vehicle.findMany({ where: { type: 'AMBULANCE', status: 'AVAILABLE', capabilities: { some: { capability: { code: 'ADVANCED_LIFE_SUPPORT' } } } } });
  if (!als.length) return null;
  const nodes = await prisma.roadNode.findMany();
  const scored = nodes.map((n) => ({ n, d: Math.min(...als.map((v) => haversineKm(v, n))) }));
  // Far enough that the vehicle visibly travels, close enough for a short demo.
  const good = scored.filter((s) => s.d >= 2.5 && s.d <= 6).sort(() => Math.random() - 0.5);
  return (good[0] ?? scored.sort((a, b) => b.d - a.d)[0]).n;
}

async function run(actor: Actor) {
  const cfg = await configRepository.get();
  let blockedSegment: string | null = null;
  trackingService.acquire('demo', Math.max(8, cfg.simulationSpeed));
  try {
    let node = await chooseLocation();
    if (!node) {
      await simulationService.reset(actor);
      node = await chooseLocation();
      if (!node) throw new AppError(409, 'NO_ALS_AMBULANCE', 'No ALS ambulance is in service. Add one under Vehicles and try again.');
    }

    step(1, 'Critical cardiac emergency reported', `Caller reports a collapsed adult near ${node.name}.`);
    const incident = await incidentService.create(
      { type: 'CARDIAC', description: 'Demo: adult collapsed, not breathing', severity: 'CRITICAL', peopleAffected: 1, lat: node.lat, lon: node.lon, address: `Near ${node.name}` },
      actor,
    );
    await sleep(2500);
    step(2, 'Incident shown on the live map', `${incident.code} is CRITICAL and now visible to every dispatcher.`, { incidentId: incident.id });
    await sleep(2500);

    const rec = await dispatchService.recommend(incident.id);
    const slot = rec.requirements[0];
    if (!slot.ranked.length) throw new Error('No available vehicle could be recommended. Reset the simulation and try again.');
    const best = slot.ranked[0];
    step(3, 'KD-Tree nearest-vehicle search', `Searched ${slot.trace.kdCandidates} nearby available ambulances without scanning the whole fleet.`, slot.trace);
    await sleep(2500);
    step(4, 'Filtered by ALS capability', `${slot.trace.afterCapabilityFilter} ambulances have Advanced Life Support.`);
    await sleep(2500);
    step(5, 'A* routes calculated', `${slot.trace.routesCalculated} routes planned on the road graph, avoiding blocked roads.`, { expanded: best.nodesExpanded });
    await sleep(2500);
    step(6, 'ETA calculated', `${best.code}: ${best.distanceKm.toFixed(1)} km, about ${Math.round(best.etaMinutes)} min with ${best.traffic} traffic.`);
    await sleep(2500);
    step(7, 'Vehicles ranked', 'Weighted score of distance, ETA, capability, traffic and workload.', slot.ranked.slice(0, 4).map((r) => ({ code: r.code, score: +r.score.toFixed(3), eta: Math.round(r.etaMinutes) })));
    await sleep(2500);
    step(8, 'Recommendation ready', `${best.code} recommended.`, { explanation: best.explanation });
    await sleep(3500);

    const [dispatch] = await dispatchService.confirm({ incidentId: incident.id, assignments: [{ vehicleId: best.vehicleId }] }, actor);
    step(9, 'Dispatcher confirms', `${best.code} assigned to ${incident.code}.`);
    await sleep(2000);
    step(10, 'Vehicle DISPATCHED', 'Driver has received the assignment.');
    await sleep(2500);
    await dispatchService.advance(dispatch.id, 'start', actor);
    step(11, 'Vehicle EN_ROUTE', 'Driver started the journey.');
    step(12, 'Vehicle moving on the map', 'Positions stream over Socket.IO.');
    await waitFor(async () => (trackingService.progress(dispatch.id)?.fraction ?? 0) > 0.35, 90_000, 'vehicle progress');

    const current = await dispatchService.get(dispatch.id);
    const prog = trackingService.progress(dispatch.id);
    const ahead = current.route!.segmentIds.slice(Math.max(1, prog?.index ?? 1));
    step(13, 'Road blockage simulated', 'A road ahead of the ambulance is closed.');
    for (const seg of ahead) {
      const res = await roadService.setStatus(seg, 'BLOCKED', actor);
      if (res.rerouted.some((r) => r.dispatchId === dispatch.id && r.success)) {
        blockedSegment = seg;
        break;
      }
      await roadService.setStatus(seg, 'OPEN', actor); // no detour exists here, try another road
    }
    const after = await dispatchService.get(dispatch.id);
    step(14, 'A* recalculated the route', blockedSegment ? `New ETA ${Math.round(after.etaMinutes)} min.` : 'No alternative road was available; route unchanged.', { version: after.route?.version });

    await waitFor(async () => (await prisma.dispatch.findUnique({ where: { id: dispatch.id } }))?.status === 'ARRIVED', 180_000, 'arrival');
    step(15, 'Destination reached', 'Vehicle reached the incident location.');
    step(16, 'Vehicle ARRIVED', `${best.code} is on scene.`);
    await sleep(4000);
    await dispatchService.advance(dispatch.id, 'complete', actor);
    step(17, 'Incident resolved', 'Patient handed over; vehicle returning to station.');
    const done = await prisma.incident.findUnique({ where: { id: incident.id } });
    const d = await prisma.dispatch.findUnique({ where: { id: dispatch.id } });
    const resp = d?.arrivedAt && done ? (d.arrivedAt.getTime() - done.createdAt.getTime()) / 60000 : 0;
    step(18, 'Response time calculated', `${resp.toFixed(1)} minutes from report to arrival (simulation speed ${trackingService.multiplier()}x).`, { responseMinutes: +resp.toFixed(2) });
    const overview = await analyticsService.compute({});
    broadcast(EVENTS.ANALYTICS_UPDATED, { reason: 'DEMO' });
    step(19, 'Analytics updated', `Average response time is now ${overview.metrics.avgResponseMinutes} min across ${overview.metrics.totalIncidents} incidents.`, overview.metrics);
  } finally {
    if (blockedSegment) await roadService.setStatus(blockedSegment, 'OPEN', actor).catch(() => undefined);
    trackingService.release('demo');
  }
}

export const demoService = {
  get running() {
    return running;
  },
  async start(actor: Actor) {
    if (running) throw new AppError(409, 'DEMO_RUNNING', 'A demo is already running');
    running = true;
    abort = false;
    void run(actor)
      .catch((e: Error) => broadcast(EVENTS.DEMO_STEP, { step: -1, total: TOTAL, title: 'Demo stopped', detail: e.message }))
      .finally(() => (running = false));
    return { started: true, total: TOTAL };
  },
  stop() {
    abort = true;
    return { stopping: running };
  },
};
