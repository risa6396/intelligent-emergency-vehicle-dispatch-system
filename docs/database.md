# Database

```mermaid
erDiagram
  USER ||--o{ INCIDENT : creates
  USER ||--o| VEHICLE : drives
  STATION ||--o{ VEHICLE : houses
  VEHICLE ||--o{ VEHICLE_CAPABILITY : has
  CAPABILITY ||--o{ VEHICLE_CAPABILITY : granted_by
  VEHICLE ||--o{ VEHICLE_LOCATION : reports
  INCIDENT ||--o{ DISPATCH : needs
  VEHICLE ||--o{ DISPATCH : serves
  DISPATCH ||--o| ROUTE : follows
  INCIDENT ||--o{ INCIDENT_HISTORY : records
  ROAD_NODE ||--o{ ROAD_SEGMENT : source
  ROAD_NODE ||--o{ ROAD_SEGMENT : destination
  ROAD_SEGMENT ||--o{ TRAFFIC_CONDITION : history
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_LOG : performs
```

`DispatchConfiguration` is a single row (id = 1) holding scoring weights and simulation settings.

## Deliberate design choices
- **Role** is a Prisma enum, not a table: the four roles are fixed and checked in code.
- **RoutePoint** is stored as a JSON polyline on `Route.points` rather than a table. The points are always read and written together and never queried individually.
- Incident `requirements` is JSON (`[{service, count, capabilities[]}]`) because multi-vehicle needs are read as one unit. `requiredService`/`requiredCapabilities` mirror the first slot for simple queries.
- `Incident.number` is an autoincrement; the public code is `INC-(1000 + number)`.
- `Incident.simulated` marks demo/simulated incidents so *Reset simulation* only touches those.

## Indexes
`Vehicle(status)`, `Vehicle(type)`, `Vehicle(type,status)`, `Incident(status)`, `Incident(severity)`, `Incident(createdAt)`, `Dispatch(status)`, `Dispatch(incidentId)`, `Dispatch(vehicleId)`, `RoadSegment(status)`, `VehicleLocation(vehicleId, recordedAt)`, `Notification(userId, read)`, `AuditLog(createdAt)`, `AuditLog(entity, entityId)`.

Spatial nearest-neighbour search is done by the application-level KD-Tree, not by PostgreSQL.

## Retention note
`VehicleLocation` rows are written at most once per vehicle per 10 s. For a fleet of 1,000+ vehicles, partition or prune this table.
