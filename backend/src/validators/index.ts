import { z } from 'zod';

export const lat = z.coerce.number().min(-90).max(90);
export const lon = z.coerce.number().min(-180).max(180);
export const id = z.string().min(1);

export const Role = z.enum(['ADMIN', 'DISPATCHER', 'DRIVER', 'VIEWER']);
export const VehicleType = z.enum(['AMBULANCE', 'FIRE_TRUCK', 'POLICE', 'RESCUE', 'MEDICAL_RESPONSE']);
export const VehicleStatus = z.enum(['AVAILABLE', 'DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'RETURNING', 'OFFLINE', 'MAINTENANCE']);
export const IncidentType = z.enum(['MEDICAL', 'CARDIAC', 'ACCIDENT', 'FIRE', 'POLICE', 'RESCUE', 'DISASTER']);
export const Priority = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'ROUTINE']);
export const IncidentStatus = z.enum(['REPORTED', 'DISPATCHED', 'ON_SCENE', 'RESOLVED', 'CANCELLED']);
export const TrafficLevel = z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']);
const capabilityCodes = z.array(z.string().regex(/^[A-Z_]+$/, 'Use capability codes such as ADVANCED_LIFE_SUPPORT'));

export const loginBody = z.object({ email: z.string().email(), password: z.string().min(1) });
export const registerBody = z.object({
  email: z.string().email(),
  name: z.string().min(2),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: Role.default('VIEWER'),
});

export const idParams = z.object({ id });

export const createIncidentBody = z.object({
  type: IncidentType,
  description: z.string().min(3).max(1000),
  severity: Priority.optional(),
  severityReason: z.string().max(300).optional(),
  lat,
  lon,
  address: z.string().min(1).max(300).default('Pinned location'),
  peopleAffected: z.coerce.number().int().min(0).max(10000).default(0),
  requiredService: VehicleType.optional(),
  requiredCapabilities: capabilityCodes.optional(),
});

export const updateIncidentBody = z
  .object({
    status: IncidentStatus.optional(),
    severity: Priority.optional(),
    reason: z.string().max(300).optional(),
    description: z.string().min(3).max(1000).optional(),
    peopleAffected: z.coerce.number().int().min(0).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'Provide at least one field to update');

export const incidentQuery = z.object({
  status: IncidentStatus.optional(),
  type: IncidentType.optional(),
  severity: Priority.optional(),
  active: z.enum(['true', 'false']).optional(),
});

export const createVehicleBody = z.object({
  code: z.string().min(2).max(20),
  registration: z.string().min(3).max(20),
  name: z.string().min(2),
  type: VehicleType,
  model: z.string().min(1),
  stationId: id,
  driverId: id.nullable().optional(),
  lat: lat.optional(),
  lon: lon.optional(),
  fuelLevel: z.coerce.number().int().min(0).max(100).default(100),
  status: VehicleStatus.default('AVAILABLE'),
  capabilityCodes: capabilityCodes.default([]),
});
export const updateVehicleBody = createVehicleBody.partial();

export const locationBody = z.object({
  lat,
  lon,
  speed: z.coerce.number().min(0).max(250).default(0),
  heading: z.coerce.number().min(0).max(360).default(0),
});

export const recommendBody = z.object({ incidentId: id });
export const confirmBody = z.object({
  incidentId: id,
  assignments: z
    .array(z.object({ vehicleId: id, overrideReason: z.string().max(300).optional() }))
    .min(1, 'Select at least one vehicle'),
});
export const cancelBody = z.object({ dispatchId: id, reason: z.string().max(300).optional() });

const point = z.object({ lat, lon });
export const routeBody = z.object({ from: point, to: point, algorithm: z.enum(['A_STAR', 'DIJKSTRA']).default('A_STAR') });

export const roadStatusBody = z.object({ status: z.enum(['OPEN', 'BLOCKED']) });
export const roadTrafficBody = z.object({ level: TrafficLevel, factor: z.coerce.number().min(1).max(5).optional() });
export const createNodeBody = z.object({ name: z.string().min(1), lat, lon });
export const createSegmentBody = z.object({
  name: z.string().min(1),
  sourceId: id,
  destId: id,
  speedLimitKmh: z.coerce.number().min(5).max(150),
  distanceKm: z.coerce.number().positive().optional(),
  bidirectional: z.boolean().default(true),
});
export const updateSegmentBody = z.object({ name: z.string().min(1).optional(), speedLimitKmh: z.coerce.number().min(5).max(150).optional() });

export const createUserBody = registerBody.extend({ active: z.boolean().default(true) });
export const updateUserBody = z.object({
  name: z.string().min(2).optional(),
  role: Role.optional(),
  active: z.boolean().optional(),
  password: z.string().min(8).optional(),
});

export const stationBody = z.object({ name: z.string().min(2), address: z.string().min(2), lat, lon });

export const configBody = z.object({
  distanceWeight: z.coerce.number().min(0).max(1),
  etaWeight: z.coerce.number().min(0).max(1),
  capabilityWeight: z.coerce.number().min(0).max(1),
  trafficWeight: z.coerce.number().min(0).max(1),
  workloadWeight: z.coerce.number().min(0).max(1),
  simulationSpeed: z.coerce.number().min(1).max(30).optional(),
  simulationIntervalSec: z.coerce.number().int().min(5).max(600).optional(),
  autoDispatch: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
});

export const analyticsQuery = z.object({
  from: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  to: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  type: IncidentType.optional(),
  severity: Priority.optional(),
  vehicleType: VehicleType.optional(),
  stationId: z.string().optional(),
});

export const auditQuery = z.object({
  search: z.string().optional(),
  entity: z.string().optional(),
  action: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(200).default(25),
});

export const driverActionParams = z.object({ action: z.enum(['accept', 'start', 'arrive', 'complete']) });
export const driverDelayBody = z.object({ minutes: z.coerce.number().min(1).max(120), reason: z.string().min(2).max(200) });
export const driverStatusBody = z.object({ status: VehicleStatus });
