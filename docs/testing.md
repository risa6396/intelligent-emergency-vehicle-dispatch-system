# Testing

```bash
cd backend  && npm test     # Jest + ts-jest + Supertest
cd frontend && npm test     # Vitest + React Testing Library
```

## Backend
| Suite | Covers |
|---|---|
| `unit/kdtree.test.ts` | nearest, k-nearest, radius, insert, remove, update, empty tree, filters, randomized comparison with brute force |
| `unit/routing.test.ts` | the A–B–C–D square from the spec (A→B→D, then A→C→D when B→D is blocked), unreachable targets, traffic, A* = Dijkstra cost, route planner snapping |
| `unit/dispatch.test.ts` | closest ≠ best (ALS beats nearer BLS when critical; nearest wins when low priority), required-capability rejection, weights, workload, state machine, requirement derivation, ETA |
| `integration/api.test.ts` | 401/403 guards, role enforcement, Zod validation, error format, 404 (rejected before database access) |

Database-backed flows (dispatch confirm, rerouting, analytics queries) are **not** covered by automated tests yet. Add Supertest tests against a throwaway PostgreSQL (e.g. a `docker compose` test service) for those.

## Frontend
Badges (text labels), recommendation panel (explanation, KD-Tree trace, confirm payload, override-reason rule), login success/failure, role-based route protection.
