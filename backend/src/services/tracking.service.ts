import { prisma } from '../config/prisma';
import { LatLng, bearingDeg, haversineKm, moveToward } from '../algorithms/routing/geo';
import { SYSTEM_ACTOR } from './audit.service';
import { dispatchService } from './dispatch.service';
import { vehicleService } from './vehicle.service';

interface Track {
  dispatchId: string;
  vehicleId: string;
  points: LatLng[];
  index: number;
  offsetKm: number;
  totalKm: number;
  travelledKm: number;
}

const DRIVE_SPEED_KMH = 45;
const tracks = new Map<string, Track>();
const leases = new Map<string, number>();
let timer: NodeJS.Timeout | null = null;
let ticking = false;

function lengthOf(points: LatLng[]): number {
  let t = 0;
  for (let i = 0; i < points.length - 1; i++) t += haversineKm(points[i], points[i + 1]);
  return t;
}

/**
 * Moves vehicles along their stored route polylines. It only runs while the simulation or demo holds
 * a lease; with real drivers the vehicles report their own positions through Socket.IO instead.
 */
export const trackingService = {
  register(dispatchId: string, vehicleId: string, points: LatLng[]) {
    tracks.set(dispatchId, { dispatchId, vehicleId, points, index: 0, offsetKm: 0, totalKm: lengthOf(points), travelledKm: 0 });
  },
  unregister(dispatchId: string) {
    tracks.delete(dispatchId);
  },
  /** Index of the polyline point the vehicle is heading towards, and 0..1 progress. */
  progress(dispatchId: string) {
    const t = tracks.get(dispatchId);
    return t ? { index: t.index, fraction: t.totalKm ? t.travelledKm / t.totalKm : 0 } : null;
  },

  get enabled() {
    return leases.size > 0;
  },
  multiplier() {
    return Math.max(1, ...leases.values());
  },
  acquire(name: string, multiplier: number) {
    leases.set(name, multiplier);
    if (!timer) {
      void this.syncFromDb();
      timer = setInterval(() => void this.tick(1).catch((e) => console.error('tracking tick failed', e)), 1000);
    }
  },
  release(name: string) {
    leases.delete(name);
    if (leases.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  },
  clear() {
    tracks.clear();
  },

  async syncFromDb() {
    const active = await prisma.dispatch.findMany({ where: { status: 'EN_ROUTE' }, include: { route: true } });
    for (const d of active) if (d.route && !tracks.has(d.id)) this.register(d.id, d.vehicleId, d.route.points as any);
  },

  async tick(dtSec: number) {
    if (ticking) return;
    ticking = true;
    try {
      const mult = this.multiplier();
      await Promise.all([...tracks.values()].map((t) => this.move(t, dtSec, mult)));
      await this.returnVehicles(dtSec, mult);
    } finally {
      ticking = false;
    }
  },

  async move(t: Track, dtSec: number, mult: number) {
    let dist = (DRIVE_SPEED_KMH * mult * dtSec) / 3600;
    t.travelledKm += dist;
    while (dist > 0 && t.index < t.points.length - 1) {
      const a = t.points[t.index];
      const b = t.points[t.index + 1];
      const remaining = haversineKm(a, b) - t.offsetKm;
      if (dist >= remaining) {
        dist -= remaining;
        t.index++;
        t.offsetKm = 0;
      } else {
        t.offsetKm += dist;
        dist = 0;
      }
    }
    const done = t.index >= t.points.length - 1;
    const pos = done ? t.points[t.points.length - 1] : moveToward(t.points[t.index], t.points[t.index + 1], t.offsetKm);
    const heading = done ? 0 : bearingDeg(t.points[t.index], t.points[t.index + 1]);
    await vehicleService.updateLocation(t.vehicleId, { lat: pos.lat, lon: pos.lon, speed: done ? 0 : DRIVE_SPEED_KMH, heading });
    if (done) {
      tracks.delete(t.dispatchId);
      await dispatchService.advance(t.dispatchId, 'arrive', SYSTEM_ACTOR);
    }
  },

  async returnVehicles(dtSec: number, mult: number) {
    const returning = await prisma.vehicle.findMany({ where: { status: 'RETURNING' }, include: { station: true } });
    for (const v of returning) {
      const step = (DRIVE_SPEED_KMH * mult * dtSec) / 3600;
      const remaining = haversineKm(v, v.station);
      if (remaining <= step) {
        await vehicleService.updateLocation(v.id, { lat: v.station.lat, lon: v.station.lon, speed: 0, heading: v.heading });
        await vehicleService.changeStatus(v.id, 'AVAILABLE', SYSTEM_ACTOR);
      } else {
        const p = moveToward(v, v.station, step);
        await vehicleService.updateLocation(v.id, { ...p, speed: DRIVE_SPEED_KMH, heading: bearingDeg(v, v.station) });
      }
    }
  },
};
