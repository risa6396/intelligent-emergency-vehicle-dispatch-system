# Intelligent Emergency Vehicle Dispatch System (IEVDS)

A full-stack emergency operations platform. When an incident is reported, IEVDS works out what is needed, finds nearby suitable vehicles with a **KD-Tree**, routes them with **A\*** over a live road graph, scores them, **explains** its recommendation, lets the dispatcher confirm or override it, tracks the vehicle in real time and **re-routes** when roads close.

> The closest vehicle is not always the best vehicle. For a critical cardiac call a slightly farther ALS ambulance outranks a nearer BLS one, and the system shows why.

## Features
- Incident intake with automatic priority, vehicle type and capability requirements; dispatcher override with recorded reason
- Multi-vehicle incidents (e.g. building fire: 2 fire trucks + ambulance + rescue)
- KD-Tree spatial index (insert / remove / update / nearest / k-nearest / radius) kept in sync with vehicle positions
- A\* and Dijkstra on a PostgreSQL-backed road graph; traffic levels (×1.0 – ×2.0) and blocked roads change future routes
- Configurable dispatch scoring weights (stored in the database) and generated explanations with per-factor score bars
- Vehicle state machine with rejected invalid transitions; atomic vehicle claiming to prevent double dispatch
- Real-time tracking, reroute alerts and notifications over Socket.IO
- Roles: Admin, Dispatcher, Driver, Viewer (JWT + bcrypt); audit log with search, filters and pagination
- Analytics (response time average/median/min/max, utilization, per-hour/day/type/station) with filters
- Simulation engine and a 19-step narrated end-to-end demo; dark and light themes

## Architecture
```
 React + TypeScript (Vite)  ──REST /api──┐
 Dashboard · Live map · Dispatch · Admin │
 Driver portal · Analytics               ├── Express (routes → controllers → services → repositories → Prisma) ── PostgreSQL
           └────── Socket.IO ────────────┘            │
                                           algorithms/: KD-Tree · Graph · A* · Dijkstra · DispatchEngine
```
Details: [docs/architecture.md](docs/architecture.md).

## Pipeline
```
Incident → priority + requirements → KD-Tree k-nearest (type, status) → capability filter
 → A* route per candidate → ETA → weighted score → ranked recommendation + explanation
 → dispatcher confirms/overrides → DISPATCHED → EN_ROUTE (live positions) → road change → reroute
 → ARRIVED → resolved → response time → analytics
```

## Tech stack
React · TypeScript · Vite · TanStack Query · Zustand · Tailwind CSS · Leaflet / React-Leaflet · Recharts · Socket.IO · Node.js · Express · Prisma · PostgreSQL · Zod · JWT · bcrypt (`bcryptjs`) · Jest · Supertest · Vitest · React Testing Library · Docker

## Algorithms
| | Complexity | Notes |
|---|---|---|
| KD-Tree nearest / k-NN | avg O(log n), worst O(n) | lazy deletion + periodic balanced rebuild |
| Dijkstra (binary heap) | O((V + E) log V) | |
| A\* | depends on graph and heuristic | admissible, consistent heuristic; same cost as Dijkstra, fewer nodes expanded |
| Candidate ranking | O(k log k) | k = candidates after the KD-Tree search |

Full write-up: [docs/algorithms.md](docs/algorithms.md).

## Quick start
```bash
cp .env.example .env     # set POSTGRES_PASSWORD, JWT_SECRET, SEED_PASSWORD
docker compose up --build
```
Open http://localhost:8080 and sign in as `admin@ievds.local` (password = your `SEED_PASSWORD`). Then press **Demo → Start demo**.

Without Docker:
```bash
cd backend && npm install && npx prisma migrate dev --name init && npx prisma db seed && npm run dev
cd frontend && npm install && npm run dev
```
More in [docs/setup.md](docs/setup.md), [docs/demo.md](docs/demo.md), [docs/api.md](docs/api.md), [docs/websocket.md](docs/websocket.md), [docs/database.md](docs/database.md), [docs/testing.md](docs/testing.md).

## Screenshots
Add your own to `screenshots/` after running the demo: dashboard, live map, dispatch recommendation, vehicle management, analytics, incident details.

## Verification status (please read)
Checked in the build environment:
- Backend: **31 unit tests pass** (KD-Tree, including a randomized comparison with brute force, routing, dispatch engine, state machine, requirement derivation, ETA). The 9 API-guard tests (auth, roles, validation) passed with TypeScript diagnostics switched off, because the Prisma client could not be generated there. With a generated client, `npm test` (which runs `prisma generate` first) should run all 40; I could not confirm that.
- Frontend: `tsc` clean, production build succeeds, **9 tests pass**.

**Not** checked, because the build environment had no PostgreSQL and could not download Prisma's engines:
- The backend was never run against a live database. `prisma generate` could not run there, so type-checking of the Prisma-dependent code was done against a stub client. Expect to fix a few small type or query errors on your first `npm run build` / first run.
- The seed script, dispatch confirm, rerouting, analytics queries, the simulation and the demo have not been executed end to end. They are the first things to try, and `docs/testing.md` lists what to add tests for.
- Docker files have not been built.
- No screenshots are included.

## Known limitations and choices
- One backend instance only (the KD-Tree and route cache are in memory); see `docs/architecture.md` for scaling notes.
- Logout is client-side plus an audit entry (stateless JWT); there is no refresh-token flow.
- No rate limiting on login yet. Add `express-rate-limit` before exposing it publicly.
- Roads are a synthetic grid around Bengaluru coordinates; real OpenStreetMap import is not included. Map tiles come from the public OSM tile server, which is fine for demos but not for production traffic.
- Seed passwords come from `SEED_PASSWORD`; change them for any shared deployment.
- `bcryptjs` is used instead of native `bcrypt` to avoid native build steps in Docker.

## Optional ML extension
`EtaEstimator` (`backend/src/services/eta.service.ts`) is the seam: a FastAPI + scikit-learn service predicting response time can implement it and fall back to `RuleBasedEtaService` when unreachable. Not implemented in v1.

## License
MIT
