export const incidentCode = (n: number) => `INC-${1000 + n}`;

export const vehicleInclude = {
  station: true,
  driver: { select: { id: true, name: true, email: true } },
  capabilities: { include: { capability: true } },
  currentIncident: { select: { id: true, number: true } },
} as const;

export const dispatchInclude = {
  vehicle: { select: { id: true, code: true, name: true, type: true, status: true, lat: true, lon: true, speed: true, driverId: true } },
  incident: { select: { id: true, number: true, type: true, severity: true, lat: true, lon: true, address: true, status: true, createdAt: true } },
  route: true,
} as const;

export const incidentInclude = {
  dispatches: { include: dispatchInclude, orderBy: { dispatchedAt: 'asc' as const } },
  createdBy: { select: { id: true, name: true } },
  assignedDispatcher: { select: { id: true, name: true } },
} as const;

export function vehicleDTO(v: any) {
  return {
    id: v.id,
    code: v.code,
    registration: v.registration,
    name: v.name,
    type: v.type,
    model: v.model,
    status: v.status,
    lat: v.lat,
    lon: v.lon,
    speed: v.speed,
    heading: v.heading,
    fuelLevel: v.fuelLevel,
    stationId: v.stationId,
    stationName: v.station?.name ?? null,
    driver: v.driver ? { id: v.driver.id, name: v.driver.name, email: v.driver.email } : null,
    capabilities: (v.capabilities ?? []).map((c: any) => c.capability.code),
    currentIncident: v.currentIncident ? { id: v.currentIncident.id, code: incidentCode(v.currentIncident.number) } : null,
    lastLocationAt: v.lastLocationAt,
    createdAt: v.createdAt,
  };
}

export function dispatchDTO(d: any) {
  return {
    id: d.id,
    incidentId: d.incidentId,
    incidentCode: d.incident ? incidentCode(d.incident.number) : undefined,
    incidentType: d.incident?.type,
    severity: d.incident?.severity,
    destination: d.incident ? { lat: d.incident.lat, lon: d.incident.lon, address: d.incident.address } : undefined,
    vehicleId: d.vehicleId,
    vehicleCode: d.vehicle?.code,
    vehicleName: d.vehicle?.name,
    vehicleType: d.vehicle?.type,
    vehicle: d.vehicle ? { lat: d.vehicle.lat, lon: d.vehicle.lon, speed: d.vehicle.speed, status: d.vehicle.status } : undefined,
    status: d.status,
    etaMinutes: d.etaMinutes + (d.delayMinutes ?? 0),
    distanceKm: d.distanceKm,
    score: d.score,
    explanation: d.explanation,
    overridden: d.overridden,
    overrideReason: d.overrideReason,
    delayMinutes: d.delayMinutes,
    dispatchedAt: d.dispatchedAt,
    acceptedAt: d.acceptedAt,
    startedAt: d.startedAt,
    arrivedAt: d.arrivedAt,
    completedAt: d.completedAt,
    route: d.route
      ? {
          algorithm: d.route.algorithm,
          distanceKm: d.route.distanceKm,
          etaMinutes: d.route.etaMinutes,
          points: d.route.points,
          segmentIds: d.route.segmentIds,
          version: d.route.version,
        }
      : null,
  };
}

export function incidentDTO(i: any) {
  return {
    id: i.id,
    code: incidentCode(i.number),
    type: i.type,
    description: i.description,
    severity: i.severity,
    originalSeverity: i.originalSeverity,
    lat: i.lat,
    lon: i.lon,
    address: i.address,
    peopleAffected: i.peopleAffected,
    requiredService: i.requiredService,
    requiredCapabilities: i.requiredCapabilities,
    requirements: i.requirements,
    status: i.status,
    simulated: i.simulated,
    createdAt: i.createdAt,
    verifiedAt: i.verifiedAt,
    dispatchedAt: i.dispatchedAt,
    arrivedAt: i.arrivedAt,
    resolvedAt: i.resolvedAt,
    createdBy: i.createdBy ?? null,
    assignedDispatcher: i.assignedDispatcher ?? null,
    dispatches: (i.dispatches ?? []).map(dispatchDTO),
  };
}
