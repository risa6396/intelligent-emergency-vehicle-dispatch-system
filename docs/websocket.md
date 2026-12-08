# Socket.IO

Connect with `io(url, { auth: { token } })`. The JWT is verified in the handshake; rooms `role:<ROLE>` and `user:<id>` are joined automatically.

## Server → client
| Event | Payload |
|---|---|
| `VEHICLE_LOCATION_UPDATED` | `{ id, code, type, status, lat, lon, speed, heading, lastLocationAt }` |
| `VEHICLE_STATUS_CHANGED` | vehicle DTO (or `{ id, code, status }`) |
| `INCIDENT_CREATED` / `INCIDENT_UPDATED` | incident DTO or partial `{ id, status, ... }` |
| `VEHICLE_DISPATCHED` | dispatch DTO with route |
| `VEHICLE_ARRIVED` | `{ dispatchId, incidentId, vehicleCode, responseMinutes }` |
| `INCIDENT_RESOLVED` | `{ id, code, status, resolvedAt }` |
| `ROUTE_RECALCULATED` | `{ dispatchId, vehicleCode, reason, changed, previousEtaMinutes, route }` |
| `ROAD_BLOCKED` / `ROAD_UPDATED` | road segment |
| `CRITICAL_ALERT` | `{ incidentId, code, type, address }` |
| `NOTIFICATION_CREATED` | notification (broadcast, or to `user:<id>` only) |
| `DEMO_STEP` | `{ step, total, title, detail, data }` (`step: -1` = stopped) |
| `SIMULATION_STATE`, `ANALYTICS_UPDATED` | state / `{ reason }` |

## Client → server
| Event | Who | Payload |
|---|---|---|
| `vehicle:location` | DRIVER | `{ lat, lon, speed?, heading? }`, applied to the driver's own vehicle only |

The client folds `VEHICLE_LOCATION_UPDATED` straight into the TanStack Query cache (no refetch) and invalidates queries for the other events.
