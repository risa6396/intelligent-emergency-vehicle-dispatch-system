# Algorithms

## KD-Tree (`algorithms/kdtree/KDTree.ts`)
2-D tree over (lat, lon) projected to local kilometres (equirectangular projection), so splits and pruning use real distances.

| Operation | Average | Worst |
|---|---|---|
| build | O(n log n) | O(n log n) |
| insert | O(log n) | O(n) |
| remove | O(1) tombstone + amortised rebuild | |
| nearestNeighbor / kNearestNeighbors | O(log n) | O(n) |
| radiusSearch | O(√n + m) | O(n) |

- **Lazy deletion.** Removed nodes are tombstoned; the tree is rebuilt balanced when tombstones exceed half the live points, or when inserts since the last rebuild exceed the tree size. This keeps frequent position updates cheap without letting the tree degrade.
- **Filtered search.** `kNearestNeighbors(lat, lon, k, filter)` applies the filter during traversal, so "nearest *available ambulances*" never visits other vehicle types' results.
- Pruning uses `diff² <= worst` (not `<`) so points that tie on a split axis are not missed.
- A randomized test compares 50 k-NN queries against brute force after 600 inserts, updates and removals.

## Dijkstra and A* (`algorithms/routing/pathSearch.ts`)
One best-first search; Dijkstra uses h = 0, A* uses h = straight-line km ÷ fastest road speed × 60 (minutes).
- Edge cost = `baseTimeMin × trafficFactor` (LOW 1.0, MODERATE 1.2, HIGH 1.5, SEVERE 2.0).
- Edges with status `BLOCKED` are skipped.
- The heuristic is admissible and consistent because an edge is never shorter than the straight line between its endpoints and no road is faster than the maximum. A* therefore returns the same optimal cost as Dijkstra, expanding fewer nodes (asserted in tests; the result exposes `nodesExpanded`).
- Binary min-heap: Dijkstra is O((V + E) log V). A*'s cost depends on the graph and heuristic quality.
- `RoutePlanner` snaps arbitrary coordinates to the nearest road node (second KD-Tree) and adds the off-network legs at 25 km/h.

## Dispatch scoring (`algorithms/dispatch/DispatchEngine.ts`)
```
score = wD·dist/maxDist + wE·eta/maxEta + wC·m·capPenalty + wT·trafficPenalty + wW·workloadPenalty
```
Lower is better. Weights come from PostgreSQL and are normalised to sum to 1.
- `capPenalty` = fraction of the incident's *preferred* capabilities the vehicle lacks (e.g. cardiac prefers ALS + defibrillator). *Required* capabilities are a hard filter, not a score.
- `m` = 3 for CRITICAL, 2 for HIGH, 1 otherwise. This is what lets a farther ALS ambulance beat a nearer BLS one for a critical cardiac call but not for a low-priority one (both cases are unit tests).
- `trafficPenalty` = (average route traffic factor − 1) clamped to [0, 1]. `workloadPenalty` = assignments in the last 6 h (capped at 3) ÷ 3, +0.5 if still returning.
- Sorting k candidates: O(k log k).

Explanations are generated from the same numbers (distance, ETA, capability match, availability, workload, traffic, and whether the vehicle is the closest or only the best fit).

## ETA (`services/eta.service.ts`)
`ETA = traffic-adjusted driving time + 0.1 min per intersection`. It sits behind the `EtaEstimator` interface so an ML model can replace it (see the optional extension in the README).

## Vehicle state machine (`algorithms/dispatch/vehicleStateMachine.ts`)
`AVAILABLE → DISPATCHED → EN_ROUTE → ARRIVED → RETURNING → AVAILABLE`, plus OFFLINE/MAINTENANCE entry and exit, cancellation (`DISPATCHED → AVAILABLE`, `EN_ROUTE → RETURNING`) and redirecting a returning vehicle. Everything else (e.g. `AVAILABLE → ARRIVED`) throws and the API returns `409 INVALID_STATE_TRANSITION`.
