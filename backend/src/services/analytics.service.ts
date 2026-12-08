import { prisma } from '../config/prisma';

export interface AnalyticsFilters {
  from?: string;
  to?: string;
  type?: string;
  severity?: string;
  vehicleType?: string;
  stationId?: string;
}

const mins = (a: Date, b: Date) => (a.getTime() - b.getTime()) / 60000;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r1 = (n: number) => Math.round(n * 10) / 10;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export const analyticsService = {
  async compute(f: AnalyticsFilters) {
    const to = f.to ? new Date(f.to.length === 10 ? `${f.to}T23:59:59.999Z` : f.to) : new Date();
    const from = f.from ? new Date(f.from) : new Date(to.getTime() - 7 * 86400000);
    const where: any = { createdAt: { gte: from, lte: to } };
    if (f.type) where.type = f.type;
    if (f.severity) where.severity = f.severity;
    if (f.vehicleType || f.stationId)
      where.dispatches = { some: { vehicle: { ...(f.vehicleType ? { type: f.vehicleType } : {}), ...(f.stationId ? { stationId: f.stationId } : {}) } } };

    const incidents = await prisma.incident.findMany({
      where,
      include: { dispatches: { include: { vehicle: { select: { id: true, code: true, type: true, stationId: true, station: { select: { name: true } } } } } } },
    });

    const responses: number[] = [];
    const dispatchTimes: number[] = [];
    const byType: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    const perHour = Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, '0')}:00`, incidents: 0 }));
    const perDay = new Map<string, { incidents: number; resp: number[] }>();
    const byStation = new Map<string, number>();
    const perf = new Map<string, { travel: number[]; count: number }>();
    const busy = new Map<string, { code: string; type: string; minutes: number }>();
    const windowMin = Math.max(1, mins(to, from));
    let completed = 0;
    let cancelled = 0;

    for (const i of incidents) {
      byType[i.type] = (byType[i.type] ?? 0) + 1;
      bySeverity[i.severity] = (bySeverity[i.severity] ?? 0) + 1;
      perHour[i.createdAt.getHours()].incidents++;
      const day = perDay.get(dayKey(i.createdAt)) ?? { incidents: 0, resp: [] };
      day.incidents++;
      const arrivals = i.dispatches.filter((d) => d.arrivedAt).map((d) => d.arrivedAt!.getTime());
      if (arrivals.length) {
        const rt = mins(new Date(Math.min(...arrivals)), i.createdAt);
        responses.push(rt);
        day.resp.push(rt);
      }
      perDay.set(dayKey(i.createdAt), day);
      if (i.dispatchedAt) dispatchTimes.push(mins(i.dispatchedAt, i.createdAt));

      const stations = new Set<string>();
      for (const d of i.dispatches) {
        if (d.status === 'COMPLETED') completed++;
        if (d.status === 'CANCELLED') cancelled++;
        stations.add(d.vehicle.station.name);
        if (d.arrivedAt) {
          const p = perf.get(d.vehicle.type) ?? { travel: [], count: 0 };
          p.travel.push(mins(d.arrivedAt, d.dispatchedAt));
          perf.set(d.vehicle.type, p);
        }
        if (d.status !== 'CANCELLED') {
          const end = d.completedAt ?? new Date();
          const overlap = Math.max(0, mins(new Date(Math.min(end.getTime(), to.getTime())), new Date(Math.max(d.dispatchedAt.getTime(), from.getTime()))));
          const b = busy.get(d.vehicleId) ?? { code: d.vehicle.code, type: d.vehicle.type, minutes: 0 };
          b.minutes += overlap;
          busy.set(d.vehicleId, b);
        }
      }
      stations.forEach((s) => byStation.set(s, (byStation.get(s) ?? 0) + 1));
      for (const d of i.dispatches) {
        const p = perf.get(d.vehicle.type) ?? { travel: [], count: 0 };
        p.count++;
        perf.set(d.vehicle.type, p);
      }
    }

    const [activeIncidents, criticalIncidents, availableVehicles, enRouteVehicles, totalVehicles] = await Promise.all([
      prisma.incident.count({ where: { status: { in: ['REPORTED', 'DISPATCHED', 'ON_SCENE'] } } }),
      prisma.incident.count({ where: { status: { in: ['REPORTED', 'DISPATCHED', 'ON_SCENE'] }, severity: 'CRITICAL' } }),
      prisma.vehicle.count({ where: { status: 'AVAILABLE' } }),
      prisma.vehicle.count({ where: { status: 'EN_ROUTE' } }),
      prisma.vehicle.count(),
    ]);

    const utilization = [...busy.values()].map((b) => ({ vehicle: b.code, type: b.type, utilizationPct: r1(Math.min(100, (b.minutes / windowMin) * 100)) })).sort((a, b) => b.utilizationPct - a.utilizationPct);
    const settled = completed + cancelled;

    return {
      range: { from, to },
      live: { activeIncidents, criticalIncidents, availableVehicles, enRouteVehicles, totalVehicles },
      metrics: {
        totalIncidents: incidents.length,
        criticalIncidentCount: bySeverity.CRITICAL ?? 0,
        avgResponseMinutes: r1(avg(responses)),
        medianResponseMinutes: r1(median(responses)),
        fastestResponseMinutes: r1(responses.length ? Math.min(...responses) : 0),
        slowestResponseMinutes: r1(responses.length ? Math.max(...responses) : 0),
        avgDispatchMinutes: r1(avg(dispatchTimes)),
        vehicleUtilizationPct: r1(avg(utilization.map((u) => u.utilizationPct))),
        incidentsPerDay: r1(incidents.length / Math.max(1, windowMin / 1440)),
        dispatchSuccessRatePct: settled ? r1((completed / settled) * 100) : 100,
      },
      charts: {
        incidentsByType: Object.entries(byType).map(([name, value]) => ({ name, value })),
        incidentsBySeverity: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'ROUTINE'].map((name) => ({ name, value: bySeverity[name] ?? 0 })),
        incidentsPerHour: perHour,
        incidentsPerDay: [...perDay.entries()].sort().map(([day, v]) => ({ day, incidents: v.incidents })),
        responseTrend: [...perDay.entries()].sort().filter(([, v]) => v.resp.length).map(([day, v]) => ({ day, avgResponse: r1(avg(v.resp)) })),
        vehicleUtilization: utilization.slice(0, 15),
        dispatchPerformance: [...perf.entries()].map(([type, p]) => ({ type, avgTravelMinutes: r1(avg(p.travel)), dispatches: p.count })),
        incidentsByStation: [...byStation.entries()].map(([name, value]) => ({ name, value })),
      },
    };
  },
};
