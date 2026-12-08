# Guided demo

Sign in as `admin@ievds.local` or a dispatcher, open the **Dashboard**, and press **Demo** (top bar) → **Start demo**. Keep the live map visible.

| # | What happens | What it exercises |
|---|---|---|
| 1–2 | A CRITICAL cardiac incident is created and appears on the map | priority analysis, `INCIDENT_CREATED`, `CRITICAL_ALERT` |
| 3 | KD-Tree finds nearby available ambulances | `VehicleSpatialIndex.nearest` with type/status filter |
| 4 | Candidates filtered by Advanced Life Support | capability filtering |
| 5–6 | A* routes and ETAs are computed | `RoutePlanner`, `EtaEstimator` |
| 7–8 | Vehicles ranked, best one explained | `DispatchEngine` |
| 9–10 | Dispatch confirmed → DISPATCHED | atomic vehicle claim |
| 11–12 | EN_ROUTE, vehicle drives along the route | `TrackingService`, `VEHICLE_LOCATION_UPDATED` |
| 13–14 | A road ahead is blocked; the route is recalculated | `roadService.rerouteAffected`, `ROUTE_RECALCULATED` |
| 15–16 | Vehicle arrives → ARRIVED | state machine |
| 17–18 | Assignment completed, incident RESOLVED, response time computed | |
| 19 | Analytics refreshed | `analyticsService` |

The demo runs vehicles at ≥ 8× real time. To pick another scenario, use **Settings → Simulation** (random incidents, auto-dispatch, traffic changes, road closures) and **Reset** to restore the seeded state.
