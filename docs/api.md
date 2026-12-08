# REST API

Base path `/api`. Send `Authorization: Bearer <token>`. Success: `{ "success": true, "data": ... }`. Failure:
```json
{ "success": false, "error": { "code": "VEHICLE_UNAVAILABLE", "message": "Vehicle A-104 is currently dispatched and cannot be dispatched." } }
```
Common codes: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `VEHICLE_UNAVAILABLE` / `INVALID_STATE_TRANSITION` / `DUPLICATE` 409, `ROUTE_NOT_FOUND` 422.

| Area | Endpoint | Roles |
|---|---|---|
| Auth | `POST /auth/login` | public |
| | `POST /auth/register` (create account) | ADMIN |
| | `POST /auth/logout`, `GET /auth/me` | any |
| Incidents | `GET /incidents?status&type&severity&active`, `GET /incidents/:id` | any |
| | `POST /incidents` (also returns the dispatch recommendation) | ADMIN, DISPATCHER |
| | `PATCH /incidents/:id` (status, priority + reason) | ADMIN, DISPATCHER |
| | `DELETE /incidents/:id` | ADMIN |
| Vehicles | `GET /vehicles`, `GET /vehicles/:id` | any |
| | `POST`, `PATCH /:id`, `DELETE /:id` | ADMIN |
| Dispatch | `POST /dispatch/recommend` `{incidentId}` | ADMIN, DISPATCHER |
| | `POST /dispatch/confirm` `{incidentId, assignments:[{vehicleId, overrideReason?}]}` | ADMIN, DISPATCHER |
| | `POST /dispatch/cancel` `{dispatchId, reason?}` | ADMIN, DISPATCHER |
| | `GET /dispatch?active=true`, `GET /dispatch/:id` | any |
| Routing | `POST /routes/calculate` `{from, to, algorithm?}` | any |
| | `POST /routes/alternatives` (A*, Dijkstra, detour) | any |
| Analytics | `GET /analytics/overview|incidents|response-times|vehicles` (`from,to,type,severity,vehicleType,stationId`) | not DRIVER |
| Roads | `GET /roads` | any |
| | `PATCH /roads/:id/status` `{status}`, `PATCH /roads/:id/traffic` `{level, factor?}` | ADMIN |
| | `POST /roads/nodes`, `POST /roads`, `PATCH /roads/:id` | ADMIN |
| Users | `GET/POST /users`, `PATCH /users/:id`, `DELETE /users/:id` (deactivates) | ADMIN |
| Stations | `GET /stations` (any); `POST/PATCH/DELETE` | ADMIN |
| Config | `GET /config` (staff), `PUT /config` | ADMIN |
| Audit | `GET /audit-logs?search&entity&action&from&to&page&pageSize` | ADMIN |
| Notifications | `GET /notifications`, `PATCH /:id/read`, `POST /read-all` | any |
| Driver | `GET /driver/overview`, `POST /driver/assignment/{accept,start,arrive,complete}`, `POST /driver/delay`, `PATCH /driver/status`, `POST /driver/location` | DRIVER |
| Simulation | `GET /simulation/status`, `POST /simulation/{start,pause,reset}`, `POST /demo/{start,stop}` | ADMIN, DISPATCHER |

`POST /dispatch/confirm` responses include the stored explanation. Overriding the recommendation is allowed; choosing a vehicle that lacks the required capabilities needs an `overrideReason`.
