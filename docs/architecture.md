# Architecture

```
React (Vite, TanStack Query, Zustand, Leaflet, Recharts)
        │  REST (/api)            │  Socket.IO (JWT in handshake)
        ▼                         ▼
Express app ── routes → controllers → services → repositories → Prisma → PostgreSQL
                                 │
                                 ├── algorithms/ (pure TypeScript, no I/O)
                                 │     kdtree/  graph/  routing/  dispatch/
                                 └── websocket/ (broadcast helpers)
```

## Layering rules
- **Routes** declare auth (`authenticate`, `authorize`) and Zod validation.
- **Controllers** only translate HTTP to a service call.
- **Services** hold business rules (dispatch pipeline, state transitions, rerouting, analytics).
- **Repositories** wrap the common Prisma queries and includes.
- **algorithms/** has no database or HTTP imports, so it is unit-tested in isolation.

## Process-wide state
- `spatialIndex` (KD-Tree of vehicles) is rebuilt from PostgreSQL at start-up and updated on every location or status change.
- `routeService` caches a `RoutePlanner` (road graph + KD-Tree of nodes). Any road, traffic or status change calls `invalidate()`, so the next route uses fresh data.
- Both are in-memory, so the backend runs as **one instance**. Scaling out needs a shared index (e.g. rebuild on a Redis pub/sub signal) and the Socket.IO Redis adapter.

## Dispatch pipeline (`dispatch.service.ts`)
1. Load incident and its requirements (service, count, capabilities).
2. KD-Tree `kNearest` with a type/status filter. Widen k ×3 while too few candidates have the capability.
3. Load capabilities for the candidates and discard those missing required ones.
4. A* route per remaining candidate (`RoutePlanner`), ETA via `EtaEstimator`.
5. `DispatchEngine.rank` scores and explains.
6. `confirm` re-ranks, validates every assignment, then claims each vehicle with an atomic `updateMany ... WHERE status IN (AVAILABLE, RETURNING)` so two dispatchers cannot take the same vehicle.

## Real-time
- Vehicle positions arrive from drivers (`vehicle:location`) or from `TrackingService` during a simulation or demo.
- Road changes trigger `rerouteAffected`, which re-plans active dispatches from the vehicle's current position and emits `ROUTE_RECALCULATED`.
