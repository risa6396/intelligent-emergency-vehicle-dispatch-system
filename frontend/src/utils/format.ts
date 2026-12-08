import type { IncidentStatus, IncidentType, Priority, VehicleStatus, VehicleType } from '../types';

export const humanize = (s: string) => s.toLowerCase().split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
export const minutes = (m: number) => `${Math.max(1, Math.round(m))} min`;
export const km = (n: number) => `${n.toFixed(1)} km`;
export const timeAgo = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
export const dateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export const PRIORITIES: Priority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'ROUTINE'];
export const INCIDENT_TYPES: IncidentType[] = ['MEDICAL', 'CARDIAC', 'ACCIDENT', 'FIRE', 'POLICE', 'RESCUE', 'DISASTER'];
export const VEHICLE_TYPES: VehicleType[] = ['AMBULANCE', 'FIRE_TRUCK', 'POLICE', 'RESCUE', 'MEDICAL_RESPONSE'];
export const VEHICLE_STATUSES: VehicleStatus[] = ['AVAILABLE', 'DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'RETURNING', 'OFFLINE', 'MAINTENANCE'];
export const INCIDENT_STATUSES: IncidentStatus[] = ['REPORTED', 'DISPATCHED', 'ON_SCENE', 'RESOLVED', 'CANCELLED'];

/** Tailwind text/background classes per priority; colour is never the only signal (labels are always shown). */
export const priorityTone: Record<Priority, string> = {
  CRITICAL: 'bg-crit/15 text-crit ring-crit/40', HIGH: 'bg-high/15 text-high ring-high/40', MEDIUM: 'bg-med/15 text-med ring-med/40',
  LOW: 'bg-low/15 text-low ring-low/40', ROUTINE: 'bg-mute/15 text-mute ring-mute/30',
};
export const statusTone = (s: string): string => {
  if (['AVAILABLE', 'RESOLVED', 'COMPLETED'].includes(s)) return 'bg-ok/15 text-ok ring-ok/40';
  if (['DISPATCHED', 'REPORTED'].includes(s)) return 'bg-med/15 text-med ring-med/40';
  if (['EN_ROUTE', 'ON_SCENE', 'ARRIVED'].includes(s)) return 'bg-brand/15 text-brand ring-brand/40';
  if (['RETURNING'].includes(s)) return 'bg-low/15 text-low ring-low/40';
  if (['MAINTENANCE', 'BLOCKED'].includes(s)) return 'bg-high/15 text-high ring-high/40';
  return 'bg-mute/15 text-mute ring-mute/30'; // OFFLINE, CANCELLED, OPEN, unknown
};
export const priorityHex: Record<Priority, string> = { CRITICAL: '#F0443B', HIGH: '#F0803C', MEDIUM: '#E3B341', LOW: '#4C9BE8', ROUTINE: '#8A98A5' };
export const vehicleStatusHex = (s: VehicleStatus) =>
  ({ AVAILABLE: '#34B27B', DISPATCHED: '#E3B341', EN_ROUTE: '#3CC4D6', ARRIVED: '#3CC4D6', RETURNING: '#4C9BE8', OFFLINE: '#6B7885', MAINTENANCE: '#F0803C' })[s];
export const vehicleLetter: Record<VehicleType, string> = { AMBULANCE: 'A', FIRE_TRUCK: 'F', POLICE: 'P', RESCUE: 'R', MEDICAL_RESPONSE: 'M' };
export const trafficHex = { LOW: '#6B7885', MODERATE: '#E3B341', HIGH: '#F0803C', SEVERE: '#F0443B' } as const;
