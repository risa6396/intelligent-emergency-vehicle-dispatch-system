import L from 'leaflet';
import type { IncidentType, Priority, VehicleStatus, VehicleType } from '../types';
import { priorityHex, vehicleLetter, vehicleStatusHex } from '../utils/format';

export const vehicleIcon = (type: VehicleType, status: VehicleStatus) =>
  L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div class="veh-icon" style="width:26px;height:26px;background:${vehicleStatusHex(status)}">${vehicleLetter[type]}</div>`,
  });

const incidentGlyph: Record<IncidentType, string> = { MEDICAL: '+', CARDIAC: '♥', ACCIDENT: '!', FIRE: '▲', POLICE: '★', RESCUE: '⚑', DISASTER: '✕' };
export const incidentIcon = (type: IncidentType, severity: Priority) =>
  L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div class="inc-icon ${severity === 'CRITICAL' ? 'inc-crit' : ''}" style="background:${priorityHex[severity]}"><span>${incidentGlyph[type]}</span></div>`,
  });

export const stationIcon = L.divIcon({
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  html: '<div style="width:18px;height:18px;border-radius:3px;background:#1b2530;border:2px solid #3CC4D6;color:#3CC4D6;font-size:10px;font-weight:700;display:grid;place-items:center">S</div>',
});

export const pinIcon = L.divIcon({
  className: '',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
  html: '<div style="width:20px;height:20px;border-radius:9999px;background:#3CC4D6;border:3px solid #fff;box-shadow:0 0 0 2px #0D1217"></div>',
});
