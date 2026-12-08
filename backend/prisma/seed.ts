/* Seeds a realistic demo dataset: 5 stations, 20 vehicles, 30 road nodes, 50 road segments,
 * 20 incidents (5 active), 10 users and capabilities. Re-runnable: it clears existing data first. */
import 'dotenv/config';
import { PrismaClient, User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Graph } from '../src/algorithms/graph/Graph';
import { RoutePlanner } from '../src/algorithms/routing/RoutePlanner';
import { haversineKm, LatLng } from '../src/algorithms/routing/geo';
import { deriveNeed, IncidentType, Requirement } from '../src/algorithms/dispatch/requirements';
import { TRAFFIC_FACTORS, TrafficLevel } from '../src/utils/traffic';

const prisma = new PrismaClient();
let seed = 20240607;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const between = (a: number, b: number) => a + rnd() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const MIN = 60000;

const ROWS = 5;
const COLS = 6;
const rowNames = ['Ring Road', 'Hosur Road', 'MG Road', 'Residency Road', 'Airport Road'];
const colNames = ['1st Main', 'Church Street', 'Cubbon Road', 'Richmond Road', 'Lalbagh Road', 'Outer Link'];
const nodeId = (r: number, c: number) => `node-${r}-${c}`;
const nodePos = (r: number, c: number): LatLng => ({ lat: 12.94 + r * 0.0125, lon: 77.57 + c * 0.015 });

const CAPS = [
  ['BASIC_LIFE_SUPPORT', 'Basic Life Support', 'Ambulance'], ['ADVANCED_LIFE_SUPPORT', 'Advanced Life Support', 'Ambulance'],
  ['OXYGEN', 'Oxygen', 'Ambulance'], ['DEFIBRILLATOR', 'Defibrillator', 'Ambulance'], ['ICU_EQUIPMENT', 'ICU Equipment', 'Ambulance'],
  ['WATER_TANK', 'Water Tank', 'Fire'], ['LADDER', 'Ladder', 'Fire'], ['FOAM_SYSTEM', 'Foam System', 'Fire'], ['HYDRAULIC_RESCUE', 'Hydraulic Rescue', 'Fire'],
  ['HEAVY_RESCUE', 'Heavy Rescue', 'Rescue'], ['EXTRICATION', 'Extrication', 'Rescue'], ['DISASTER_EQUIPMENT', 'Disaster Equipment', 'Rescue'],
  ['PATROL_UNIT', 'Patrol Unit', 'Police'], ['TRAFFIC_CONTROL', 'Traffic Control', 'Police'],
];

const STATIONS = [
  { name: 'Central Station', rc: [2, 2] }, { name: 'North Station', rc: [4, 2] }, { name: 'East Station', rc: [2, 5] },
  { name: 'South Station', rc: [0, 3] }, { name: 'West Station', rc: [3, 0] },
];

const BLS = 'BASIC_LIFE_SUPPORT', ALS = 'ADVANCED_LIFE_SUPPORT';
type V = { code: string; type: string; model: string; caps: string[]; station: number; status: string; driver?: number };
const VEHICLES: V[] = [
  { code: 'A-101', type: 'AMBULANCE', model: 'Force Traveller', caps: [BLS, ALS, 'OXYGEN', 'DEFIBRILLATOR', 'ICU_EQUIPMENT'], station: 0, status: 'AVAILABLE', driver: 1 },
  { code: 'A-102', type: 'AMBULANCE', model: 'Tata Winger', caps: [BLS, ALS, 'OXYGEN', 'DEFIBRILLATOR'], station: 1, status: 'AVAILABLE', driver: 2 },
  { code: 'A-103', type: 'AMBULANCE', model: 'Force Traveller', caps: [BLS, 'OXYGEN'], station: 2, status: 'EN_ROUTE', driver: 3 },
  { code: 'A-104', type: 'AMBULANCE', model: 'Tata Winger', caps: [BLS, ALS, 'OXYGEN', 'DEFIBRILLATOR'], station: 3, status: 'AVAILABLE', driver: 4 },
  { code: 'A-105', type: 'AMBULANCE', model: 'Maruti Eeco', caps: [BLS, 'OXYGEN', 'DEFIBRILLATOR'], station: 4, status: 'AVAILABLE' },
  { code: 'A-106', type: 'AMBULANCE', model: 'Force Traveller', caps: [BLS, ALS, 'OXYGEN'], station: 0, status: 'DISPATCHED' },
  { code: 'A-107', type: 'AMBULANCE', model: 'Tata Winger', caps: [BLS, ALS, 'OXYGEN', 'DEFIBRILLATOR'], station: 2, status: 'AVAILABLE' },
  { code: 'A-108', type: 'AMBULANCE', model: 'Maruti Eeco', caps: [BLS], station: 1, status: 'OFFLINE' },
  { code: 'F-201', type: 'FIRE_TRUCK', model: 'Ashok Leyland 4x2', caps: ['WATER_TANK', 'LADDER'], station: 0, status: 'AVAILABLE', driver: 5 },
  { code: 'F-202', type: 'FIRE_TRUCK', model: 'Tata 1618', caps: ['WATER_TANK', 'FOAM_SYSTEM'], station: 1, status: 'EN_ROUTE' },
  { code: 'F-203', type: 'FIRE_TRUCK', model: 'Ashok Leyland 4x2', caps: ['WATER_TANK', 'LADDER'], station: 4, status: 'EN_ROUTE' },
  { code: 'F-204', type: 'FIRE_TRUCK', model: 'Tata 1618', caps: ['WATER_TANK', 'HYDRAULIC_RESCUE'], station: 3, status: 'MAINTENANCE' },
  { code: 'F-205', type: 'FIRE_TRUCK', model: 'Ashok Leyland 4x2', caps: ['WATER_TANK', 'LADDER', 'FOAM_SYSTEM'], station: 2, status: 'AVAILABLE' },
  { code: 'P-301', type: 'POLICE', model: 'Mahindra Scorpio', caps: ['PATROL_UNIT', 'TRAFFIC_CONTROL'], station: 0, status: 'AVAILABLE', driver: 6 },
  { code: 'P-302', type: 'POLICE', model: 'Mahindra Bolero', caps: ['PATROL_UNIT'], station: 1, status: 'DISPATCHED' },
  { code: 'P-303', type: 'POLICE', model: 'Mahindra Scorpio', caps: ['PATROL_UNIT', 'TRAFFIC_CONTROL'], station: 2, status: 'OFFLINE' },
  { code: 'P-304', type: 'POLICE', model: 'Mahindra Bolero', caps: ['PATROL_UNIT'], station: 4, status: 'MAINTENANCE' },
  { code: 'R-401', type: 'RESCUE', model: 'Tata 407 Rescue', caps: ['HEAVY_RESCUE', 'EXTRICATION', 'HYDRAULIC_RESCUE'], station: 3, status: 'EN_ROUTE' },
  { code: 'R-402', type: 'RESCUE', model: 'Tata 407 Rescue', caps: ['HEAVY_RESCUE', 'EXTRICATION', 'DISASTER_EQUIPMENT'], station: 1, status: 'DISPATCHED' },
  { code: 'M-501', type: 'MEDICAL_RESPONSE', model: 'Bajaj Pulsar Responder', caps: [BLS, 'OXYGEN', 'DEFIBRILLATOR'], station: 4, status: 'OFFLINE' },
];

function pointAt(points: LatLng[], fraction: number): LatLng {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) total += haversineKm(points[i], points[i + 1]);
  let target = total * fraction;
  for (let i = 0; i < points.length - 1; i++) {
    const len = haversineKm(points[i], points[i + 1]);
    if (target <= len && len > 0) {
      const f = target / len;
      return { lat: points[i].lat + (points[i + 1].lat - points[i].lat) * f, lon: points[i].lon + (points[i + 1].lon - points[i].lon) * f };
    }
    target -= len;
  }
  return points[points.length - 1];
}

async function main() {
  const password = process.env.SEED_PASSWORD || 'ChangeMe123!';
  const hash = await bcrypt.hash(password, 10);

  for (const t of ['auditLog', 'notification', 'trafficCondition', 'incidentHistory', 'route', 'dispatch', 'vehicleLocation', 'vehicleCapability', 'vehicle', 'incident', 'station', 'capability', 'roadSegment', 'roadNode', 'user', 'dispatchConfiguration'])
    await (prisma as any)[t].deleteMany();

  await prisma.dispatchConfiguration.create({ data: { id: 1 } });
  await prisma.capability.createMany({ data: CAPS.map(([code, name, category]) => ({ code, name, category })) });
  const capRows = await prisma.capability.findMany();
  const capId = new Map(capRows.map((c) => [c.code, c.id]));

  // ---- users (10) ----
  const users = [
    { email: 'admin@ievds.local', name: 'Asha Menon', role: 'ADMIN' },
    { email: 'dispatcher1@ievds.local', name: 'Rahul Verma', role: 'DISPATCHER' },
    { email: 'dispatcher2@ievds.local', name: 'Priya Nair', role: 'DISPATCHER' },
    ...[1, 2, 3, 4, 5, 6].map((i) => ({ email: `driver${i}@ievds.local`, name: ['Karthik S', 'Meera R', 'Imran Khan', 'Divya P', 'Suresh B', 'Anita D'][i - 1], role: 'DRIVER' })),
    { email: 'viewer@ievds.local', name: 'Observer', role: 'VIEWER' },
  ];
  const userRows: User[] = [];
  for (const u of users) userRows.push(await prisma.user.create({ data: { ...u, passwordHash: hash } as any }));
  const admin = userRows[0];
  const dispatchers = userRows.filter((u) => u.role === 'DISPATCHER');
  const driverOf = (n: number) => userRows.find((u) => u.email === `driver${n}@ievds.local`)!;

  // ---- road network: 6x5 grid (30 nodes) + 49 grid roads + 1 expressway = 50 segments ----
  const nodes: { id: string; name: string; lat: number; lon: number }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) nodes.push({ id: nodeId(r, c), name: `${rowNames[r]} / ${colNames[c]}`, ...nodePos(r, c) });
  await prisma.roadNode.createMany({ data: nodes });
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const segs: any[] = [];
  const addSeg = (id: string, name: string, a: string, b: string, speed: number) => {
    const dist = haversineKm(byId.get(a)!, byId.get(b)!) * (1 + between(0, 0.08));
    segs.push({ id, name, sourceId: a, destId: b, distanceKm: dist, speedLimitKmh: speed, baseTimeMin: (dist / speed) * 60, bidirectional: true });
  };
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (c + 1 < COLS) addSeg(`seg-h-${r}-${c}`, `${rowNames[r]} (${colNames[c]} to ${colNames[c + 1]})`, nodeId(r, c), nodeId(r, c + 1), r === 2 ? 60 : r === 0 ? 30 : 40);
      if (r + 1 < ROWS) addSeg(`seg-v-${r}-${c}`, `${colNames[c]} (${rowNames[r]} to ${rowNames[r + 1]})`, nodeId(r, c), nodeId(r + 1, c), c === 2 || c === 4 ? 50 : 40);
    }
  addSeg('seg-expressway', 'Ring Expressway', nodeId(1, 1), nodeId(3, 4), 80);
  await prisma.roadSegment.createMany({ data: segs });

  const levels: TrafficLevel[] = ['MODERATE', 'HIGH', 'MODERATE', 'SEVERE', 'HIGH', 'MODERATE', 'HIGH', 'MODERATE'];
  for (let i = 0; i < levels.length; i++) {
    const s = segs[3 + i * 6];
    await prisma.roadSegment.update({ where: { id: s.id }, data: { trafficLevel: levels[i], trafficFactor: TRAFFIC_FACTORS[levels[i]] } });
    await prisma.trafficCondition.create({ data: { segmentId: s.id, level: levels[i], factor: TRAFFIC_FACTORS[levels[i]], setById: admin.id } });
    s.trafficFactor = TRAFFIC_FACTORS[levels[i]];
  }

  const graph = new Graph();
  nodes.forEach((n) => graph.addNode(n));
  segs.forEach((s) => graph.addSegment({ id: s.id, source: s.sourceId, dest: s.destId, distanceKm: s.distanceKm, speedLimitKmh: s.speedLimitKmh, baseTimeMin: s.baseTimeMin, trafficFactor: s.trafficFactor ?? 1 }));
  const planner = new RoutePlanner(graph);

  // ---- stations ----
  const stationRows = [];
  for (const s of STATIONS) {
    const p = nodePos(s.rc[0], s.rc[1]);
    stationRows.push(await prisma.station.create({ data: { name: s.name, address: `${s.name}, near ${rowNames[s.rc[0]]}`, lat: p.lat + 0.0006, lon: p.lon + 0.0006 } }));
  }

  // ---- vehicles ----
  const vehicles: Record<string, any> = {};
  for (const v of VEHICLES) {
    const st = stationRows[v.station];
    vehicles[v.code] = await prisma.vehicle.create({
      data: {
        code: v.code, registration: `KA-01-${v.type[0]}${v.code.slice(2)}`, name: `${v.type === 'AMBULANCE' ? 'Ambulance' : v.type === 'FIRE_TRUCK' ? 'Fire Truck' : v.type === 'POLICE' ? 'Police Unit' : v.type === 'RESCUE' ? 'Rescue Vehicle' : 'Medical Responder'} ${v.code}`,
        type: v.type as any, model: v.model, status: 'AVAILABLE', lat: st.lat, lon: st.lon, fuelLevel: Math.round(between(55, 100)), stationId: st.id,
        driverId: v.driver ? driverOf(v.driver).id : null, lastLocationAt: new Date(),
        capabilities: { create: v.caps.map((c) => ({ capabilityId: capId.get(c)! })) },
      },
    });
  }

  // ---- incidents ----
  const now = Date.now();
  const nodeNear = (r: number, c: number): LatLng => ({ lat: nodePos(r, c).lat + 0.0012, lon: nodePos(r, c).lon - 0.001 });
  const mk = async (type: IncidentType, severity: any, people: number, loc: LatLng, desc: string, ageMin: number, status: string, simulated: boolean) => {
    const need = deriveNeed(type, severity, people);
    const created = new Date(now - ageMin * MIN);
    return prisma.incident.create({
      data: {
        type, severity, originalSeverity: need.suggestedSeverity, description: desc, lat: loc.lat, lon: loc.lon,
        address: `${rowNames[Math.round((loc.lat - 12.94) / 0.0125)] ?? 'City'} area`, peopleAffected: people,
        requiredService: need.requiredService as any, requiredCapabilities: need.requiredCapabilities, requirements: need.requirements as any,
        status: status as any, createdAt: created, verifiedAt: created, simulated, createdById: pick(dispatchers).id,
        history: { create: [{ action: 'CREATED', userName: 'Seed', createdAt: created }] },
      },
    });
  };

  const active = async (inc: any, vCode: string, status: 'DISPATCHED' | 'EN_ROUTE', ageMin: number) => {
    const veh = vehicles[vCode];
    const route = planner.plan({ lat: veh.lat, lon: veh.lon }, inc, 'A_STAR')!;
    const dispatchedAt = new Date(now - ageMin * MIN);
    let pos: LatLng = { lat: veh.lat, lon: veh.lon };
    if (status === 'EN_ROUTE') pos = pointAt(route.points, 0.35 + rnd() * 0.2);
    await prisma.dispatch.create({
      data: {
        incidentId: inc.id, vehicleId: veh.id, status, etaMinutes: route.travelMinutes, distanceKm: route.distanceKm, dispatchedAt, acceptedAt: dispatchedAt,
        startedAt: status === 'EN_ROUTE' ? new Date(dispatchedAt.getTime() + 20000) : null,
        explanation: ['Seeded assignment'] as any, dispatchedById: pick(dispatchers).id,
        route: { create: { algorithm: 'A_STAR', distanceKm: route.distanceKm, etaMinutes: route.travelMinutes, nodeIds: route.nodeIds, segmentIds: route.segmentIds, points: route.points as any } },
      },
    });
    await prisma.vehicle.update({ where: { id: veh.id }, data: { status, currentIncidentId: inc.id, lat: pos.lat, lon: pos.lon, speed: status === 'EN_ROUTE' ? 45 : 0 } });
    await prisma.incident.update({ where: { id: inc.id }, data: { status: 'DISPATCHED', dispatchedAt } });
  };

  // 15 resolved incidents over the last 7 days (feeds analytics)
  const kinds: IncidentType[] = ['MEDICAL', 'CARDIAC', 'ACCIDENT', 'FIRE', 'POLICE', 'RESCUE', 'MEDICAL', 'ACCIDENT', 'CARDIAC', 'MEDICAL', 'FIRE', 'ACCIDENT', 'POLICE', 'MEDICAL', 'CARDIAC'];
  const pool = Object.values(vehicles);
  for (let i = 0; i < 15; i++) {
    const type = kinds[i];
    const people = type === 'POLICE' ? 0 : Math.ceil(between(1, 3));
    const sev = deriveNeed(type, 'MEDIUM', people).suggestedSeverity;
    const age = between(60, 7 * 24 * 60);
    const loc = nodeNear(Math.floor(rnd() * ROWS), Math.floor(rnd() * COLS));
    const inc = await mk(type, sev, people, loc, `${type.charAt(0)}${type.slice(1).toLowerCase()} incident (historical)`, age, 'RESOLVED', false);
    const reqs = inc.requirements as unknown as Requirement[];
    const dispatchedAt = new Date(inc.createdAt.getTime() + between(0.5, 2.5) * MIN);
    let firstArrival = Infinity;
    for (const r of reqs) {
      const v = pick(pool.filter((x: any) => VEHICLES.find((y) => y.code === x.code)!.type === r.service));
      const arrivedAt = new Date(dispatchedAt.getTime() + between(4, 14) * MIN);
      firstArrival = Math.min(firstArrival, arrivedAt.getTime());
      await prisma.dispatch.create({
        data: {
          incidentId: inc.id, vehicleId: v.id, status: 'COMPLETED', etaMinutes: between(4, 12), distanceKm: between(1.5, 6),
          dispatchedAt, acceptedAt: dispatchedAt, startedAt: new Date(dispatchedAt.getTime() + 20000), arrivedAt, completedAt: new Date(arrivedAt.getTime() + between(10, 35) * MIN),
        },
      });
    }
    await prisma.incident.update({ where: { id: inc.id }, data: { dispatchedAt, arrivedAt: new Date(firstArrival), resolvedAt: new Date(firstArrival + 20 * MIN) } });
  }

  // 5 active incidents (flagged simulated so "Reset simulation" restores a clean state)
  const i1 = await mk('CARDIAC', 'CRITICAL', 1, nodeNear(3, 3), 'Adult collapsed in shopping arcade, CPR in progress', 6, 'DISPATCHED', true);
  await active(i1, 'A-103', 'EN_ROUTE', 5);
  const i2 = await mk('FIRE', 'CRITICAL', 3, nodeNear(1, 4), 'Fire on upper floors of residential building, residents trapped', 9, 'DISPATCHED', true);
  await active(i2, 'F-202', 'EN_ROUTE', 7);
  await active(i2, 'F-203', 'EN_ROUTE', 7);
  await active(i2, 'A-106', 'DISPATCHED', 1);
  await active(i2, 'R-402', 'DISPATCHED', 1);
  const i3 = await mk('ACCIDENT', 'HIGH', 3, nodeNear(2, 1), 'Truck and two cars collided, passengers trapped', 4, 'DISPATCHED', true);
  await active(i3, 'R-401', 'EN_ROUTE', 3);
  const i4 = await mk('POLICE', 'MEDIUM', 0, nodeNear(3, 5), 'Crowd gathering blocking the road', 3, 'DISPATCHED', true);
  await active(i4, 'P-302', 'DISPATCHED', 1);
  await mk('MEDICAL', 'HIGH', 1, nodeNear(4, 4), 'Elderly patient with breathing difficulty', 1, 'REPORTED', true);

  // Statuses requested for the demo fleet (AVAILABLE 8 / EN_ROUTE 4 / DISPATCHED 3 / MAINTENANCE 2 / OFFLINE 3)
  for (const v of VEHICLES) if (v.status === 'OFFLINE' || v.status === 'MAINTENANCE') await prisma.vehicle.update({ where: { id: vehicles[v.code].id }, data: { status: v.status as any } });

  await prisma.notification.create({ data: { type: 'CRITICAL_INCIDENT', severity: 'CRITICAL', title: 'Critical incident INC-1016', message: 'Cardiac emergency, ambulance en route.', incidentId: i1.id } });
  await prisma.auditLog.create({ data: { userId: admin.id, userName: admin.name, action: 'Database seeded', entity: 'System', entityId: 'seed' } });

  console.log(`Seeded ${userRows.length} users, ${STATIONS.length} stations, ${VEHICLES.length} vehicles, ${nodes.length} road nodes, ${segs.length} road segments, 20 incidents.`);
  console.log(`Sign in with admin@ievds.local / dispatcher1@ievds.local / driver1@ievds.local using SEED_PASSWORD (default "ChangeMe123!").`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
