import { asyncHandler, ok } from '../middleware/errorHandler';
import { analyticsService } from '../services/analytics.service';
import { auditQueryService, capabilityService, configService, stationService, userService } from '../services/admin.service';
import { demoService } from '../services/demo.service';
import { driverService } from '../services/driver.service';
import { notificationService } from '../services/notification.service';
import { roadService } from '../services/road.service';
import { simulationService } from '../services/simulation.service';
import { actorOf } from './helpers';

export const roadController = {
  network: asyncHandler(async (_req, res) => ok(res, await roadService.network())),
  setStatus: asyncHandler(async (req, res) => ok(res, await roadService.setStatus(req.params.id, req.body.status, actorOf(req)))),
  setTraffic: asyncHandler(async (req, res) => ok(res, await roadService.setTraffic(req.params.id, req.body.level, req.body.factor, actorOf(req)))),
  createNode: asyncHandler(async (req, res) => ok(res, await roadService.createNode(req.body, actorOf(req)), 201)),
  createSegment: asyncHandler(async (req, res) => ok(res, await roadService.createSegment(req.body, actorOf(req)), 201)),
  updateSegment: asyncHandler(async (req, res) => ok(res, await roadService.updateSegment(req.params.id, req.body, actorOf(req)))),
};

export const analyticsController = {
  overview: asyncHandler(async (req, res) => ok(res, await analyticsService.compute(req.query as any))),
  incidents: asyncHandler(async (req, res) => {
    const a = await analyticsService.compute(req.query as any);
    ok(res, { range: a.range, total: a.metrics.totalIncidents, critical: a.metrics.criticalIncidentCount, perDay: a.metrics.incidentsPerDay, ...pick(a.charts, ['incidentsByType', 'incidentsBySeverity', 'incidentsPerHour', 'incidentsPerDay', 'incidentsByStation']) });
  }),
  responseTimes: asyncHandler(async (req, res) => {
    const a = await analyticsService.compute(req.query as any);
    ok(res, { range: a.range, ...pick(a.metrics, ['avgResponseMinutes', 'medianResponseMinutes', 'fastestResponseMinutes', 'slowestResponseMinutes', 'avgDispatchMinutes']), trend: a.charts.responseTrend });
  }),
  vehicles: asyncHandler(async (req, res) => {
    const a = await analyticsService.compute(req.query as any);
    ok(res, { range: a.range, avgUtilizationPct: a.metrics.vehicleUtilizationPct, utilization: a.charts.vehicleUtilization, performance: a.charts.dispatchPerformance });
  }),
};

function pick<T extends object>(o: T, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, (o as any)[k]]));
}

export const adminController = {
  users: {
    list: asyncHandler(async (_req, res) => ok(res, await userService.list())),
    create: asyncHandler(async (req, res) => ok(res, await userService.create(req.body, actorOf(req)), 201)),
    update: asyncHandler(async (req, res) => ok(res, await userService.update(req.params.id, req.body, actorOf(req)))),
    remove: asyncHandler(async (req, res) => ok(res, await userService.deactivate(req.params.id, actorOf(req)))),
  },
  stations: {
    list: asyncHandler(async (_req, res) => ok(res, await stationService.list())),
    create: asyncHandler(async (req, res) => ok(res, await stationService.create(req.body, actorOf(req)), 201)),
    update: asyncHandler(async (req, res) => ok(res, await stationService.update(req.params.id, req.body, actorOf(req)))),
    remove: asyncHandler(async (req, res) => {
      await stationService.remove(req.params.id, actorOf(req));
      ok(res, { deleted: true });
    }),
  },
  config: {
    get: asyncHandler(async (_req, res) => ok(res, await configService.get())),
    update: asyncHandler(async (req, res) => ok(res, await configService.update(req.body, actorOf(req)))),
  },
  capabilities: asyncHandler(async (_req, res) => ok(res, await capabilityService.list())),
  audit: asyncHandler(async (req, res) => ok(res, await auditQueryService.list(req.query as any))),
};

export const notificationController = {
  list: asyncHandler(async (req, res) => ok(res, await notificationService.list(req.user!.id))),
  read: asyncHandler(async (req, res) => ok(res, await notificationService.markRead(req.params.id))),
  readAll: asyncHandler(async (req, res) => ok(res, await notificationService.markAllRead(req.user!.id))),
};

export const driverController = {
  overview: asyncHandler(async (req, res) => ok(res, await driverService.overview(req.user!.id))),
  act: asyncHandler(async (req, res) => ok(res, await driverService.act(req.user!.id, req.params.action as any, actorOf(req)))),
  delay: asyncHandler(async (req, res) => ok(res, await driverService.delay(req.user!.id, req.body, actorOf(req)))),
  status: asyncHandler(async (req, res) => ok(res, await driverService.setStatus(req.user!.id, req.body.status, actorOf(req)))),
  location: asyncHandler(async (req, res) => ok(res, await driverService.location(req.user!.id, req.body))),
};

export const simulationController = {
  status: asyncHandler(async (_req, res) => ok(res, { ...simulationService.status(), demoRunning: demoService.running })),
  start: asyncHandler(async (_req, res) => ok(res, await simulationService.start())),
  pause: asyncHandler(async (_req, res) => ok(res, simulationService.pause())),
  reset: asyncHandler(async (req, res) => ok(res, await simulationService.reset(actorOf(req)))),
  demoStart: asyncHandler(async (req, res) => ok(res, await demoService.start(actorOf(req)), 202)),
  demoStop: asyncHandler(async (_req, res) => ok(res, demoService.stop())),
};
