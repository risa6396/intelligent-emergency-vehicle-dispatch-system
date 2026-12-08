export type Role = 'ADMIN' | 'DISPATCHER' | 'DRIVER' | 'VIEWER';
export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
export type VehicleType = 'AMBULANCE' | 'FIRE_TRUCK' | 'POLICE' | 'RESCUE' | 'MEDICAL_RESPONSE';
export type VehicleStatus = 'AVAILABLE' | 'DISPATCHED' | 'EN_ROUTE' | 'ARRIVED' | 'RETURNING' | 'OFFLINE' | 'MAINTENANCE';
export type IncidentType = 'MEDICAL' | 'CARDIAC' | 'ACCIDENT' | 'FIRE' | 'POLICE' | 'RESCUE' | 'DISASTER';
export type IncidentStatus = 'REPORTED' | 'DISPATCHED' | 'ON_SCENE' | 'RESOLVED' | 'CANCELLED';
export type DispatchStatus = 'DISPATCHED' | 'EN_ROUTE' | 'ARRIVED' | 'COMPLETED' | 'CANCELLED';
export type TrafficLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';

export interface User { id: string; email: string; name: string; role: Role; active?: boolean; createdAt?: string; vehicle?: { id: string; code: string } | null }
export interface LatLng { lat: number; lon: number }

export interface Vehicle {
  id: string; code: string; registration: string; name: string; type: VehicleType; model: string; status: VehicleStatus;
  lat: number; lon: number; speed: number; heading: number; fuelLevel: number; stationId: string; stationName: string | null;
  driver: { id: string; name: string; email: string } | null; capabilities: string[];
  currentIncident: { id: string; code: string } | null; lastLocationAt: string | null; createdAt: string;
}

export interface RouteInfo { algorithm: string; distanceKm: number; etaMinutes: number; points: LatLng[]; segmentIds: string[]; version: number }

export interface Dispatch {
  id: string; incidentId: string; incidentCode?: string; incidentType?: IncidentType; severity?: Priority;
  destination?: { lat: number; lon: number; address: string };
  vehicleId: string; vehicleCode?: string; vehicleName?: string; vehicleType?: VehicleType;
  vehicle?: { lat: number; lon: number; speed: number; status: VehicleStatus };
  status: DispatchStatus; etaMinutes: number; distanceKm: number; score: number | null; explanation: string[] | null;
  overridden: boolean; overrideReason: string | null; delayMinutes: number;
  dispatchedAt: string; acceptedAt: string | null; startedAt: string | null; arrivedAt: string | null; completedAt: string | null;
  route: RouteInfo | null;
}

export interface Requirement { service: VehicleType; count: number; capabilities: string[] }

export interface Incident {
  id: string; code: string; type: IncidentType; description: string; severity: Priority; originalSeverity: Priority;
  lat: number; lon: number; address: string; peopleAffected: number; requiredService: VehicleType; requiredCapabilities: string[];
  requirements: Requirement[]; status: IncidentStatus; simulated: boolean; createdAt: string;
  verifiedAt: string | null; dispatchedAt: string | null; arrivedAt: string | null; resolvedAt: string | null;
  createdBy: { id: string; name: string } | null; assignedDispatcher: { id: string; name: string } | null; dispatches: Dispatch[];
}
export interface IncidentHistory { id: string; action: string; reason: string | null; userName: string | null; createdAt: string; oldValue?: unknown; newValue?: unknown }

export interface Contributions { distance: number; eta: number; capability: number; traffic: number; workload: number }
export interface RankedVehicle {
  vehicleId: string; code: string; name: string; type: VehicleType; status: VehicleStatus; capabilities: string[];
  rank: number; score: number; distanceKm: number; straightLineKm: number; etaMinutes: number; traffic: string;
  algorithm: string; nodesExpanded: number; contributions: Contributions; normalized: Contributions; explanation: string[]; routePoints?: LatLng[];
}
export interface RecommendationSlot {
  service: VehicleType; count: number; needed: number; capabilities: string[]; preferred: string[];
  ranked: RankedVehicle[]; rejected: { vehicleId: string; code: string; name: string; reasons: string[] }[]; recommendedIds: string[];
  trace: { kdSearchK: number; kdCandidates: number; afterCapabilityFilter: number; routesCalculated: number };
}
export interface Recommendation {
  incident: { id: string; code: string; type: IncidentType; severity: Priority; lat: number; lon: number; address: string; status: IncidentStatus };
  weights: Record<string, number>; requirements: RecommendationSlot[]; fulfilled: boolean;
}

export interface RoadNode { id: string; name: string; lat: number; lon: number }
export interface RoadSegment {
  id: string; name: string; sourceId: string; destId: string; distanceKm: number; speedLimitKmh: number; baseTimeMin: number;
  trafficLevel: TrafficLevel; trafficFactor: number; status: 'OPEN' | 'BLOCKED'; bidirectional: boolean;
}
export interface Station { id: string; name: string; address: string; lat: number; lon: number; _count?: { vehicles: number } }
export interface Capability { id: string; code: string; name: string; category: string }
export interface AppNotification { id: string; type: string; title: string; message: string; severity: Priority; incidentId: string | null; read: boolean; createdAt: string }
export interface DispatchConfig {
  distanceWeight: number; etaWeight: number; capabilityWeight: number; trafficWeight: number; workloadWeight: number;
  simulationSpeed: number; simulationIntervalSec: number; autoDispatch: boolean; notificationsEnabled: boolean;
}
export interface AuditEntry { id: string; userName: string | null; action: string; entity: string; entityId: string; oldValue: unknown; newValue: unknown; createdAt: string }

export interface AnalyticsOverview {
  range: { from: string; to: string };
  live: { activeIncidents: number; criticalIncidents: number; availableVehicles: number; enRouteVehicles: number; totalVehicles: number };
  metrics: {
    totalIncidents: number; criticalIncidentCount: number; avgResponseMinutes: number; medianResponseMinutes: number; fastestResponseMinutes: number;
    slowestResponseMinutes: number; avgDispatchMinutes: number; vehicleUtilizationPct: number; incidentsPerDay: number; dispatchSuccessRatePct: number;
  };
  charts: {
    incidentsByType: { name: string; value: number }[]; incidentsBySeverity: { name: string; value: number }[];
    incidentsPerHour: { hour: string; incidents: number }[]; incidentsPerDay: { day: string; incidents: number }[];
    responseTrend: { day: string; avgResponse: number }[]; vehicleUtilization: { vehicle: string; type: string; utilizationPct: number }[];
    dispatchPerformance: { type: string; avgTravelMinutes: number; dispatches: number }[]; incidentsByStation: { name: string; value: number }[];
  };
}
export interface SimState { running: boolean; paused: boolean; startedAt: string | null; incidentsGenerated: number; ticks: number; demoRunning?: boolean }
export interface DemoStep { step: number; total: number; title: string; detail: string; data?: unknown; at?: string }
