import { Graph } from '../../src/algorithms/graph/Graph';
import { AStarRouter } from '../../src/algorithms/routing/AStarRouter';
import { DijkstraRouter } from '../../src/algorithms/routing/DijkstraRouter';
import { RoutePlanner } from '../../src/algorithms/routing/RoutePlanner';

/*
 *  A --2-- B
 *  |       |
 *  5       1
 *  |       |
 *  C --2-- D
 * Node coordinates are tiny so the straight-line heuristic stays admissible against the edge lengths.
 */
function square(): Graph {
  const g = new Graph();
  g.addNode({ id: 'A', lat: 12.0, lon: 77.0 });
  g.addNode({ id: 'B', lat: 12.0, lon: 77.01 });
  g.addNode({ id: 'C', lat: 12.01, lon: 77.0 });
  g.addNode({ id: 'D', lat: 12.01, lon: 77.01 });
  g.addSegment({ id: 'AB', source: 'A', dest: 'B', distanceKm: 2, speedLimitKmh: 60 });
  g.addSegment({ id: 'AC', source: 'A', dest: 'C', distanceKm: 5, speedLimitKmh: 60 });
  g.addSegment({ id: 'BD', source: 'B', dest: 'D', distanceKm: 1, speedLimitKmh: 60 });
  g.addSegment({ id: 'CD', source: 'C', dest: 'D', distanceKm: 2, speedLimitKmh: 60 });
  return g;
}

describe.each([
  ['A*', new AStarRouter()],
  ['Dijkstra', new DijkstraRouter()],
])('%s', (_name, router) => {
  it('finds A -> B -> D', () => {
    const r = router.route(square(), 'A', 'D')!;
    expect(r.nodeIds).toEqual(['A', 'B', 'D']);
    expect(r.distanceKm).toBe(3);
    expect(r.travelMinutes).toBeCloseTo(3, 5);
  });

  it('avoids blocked roads: A -> C -> D', () => {
    const g = square();
    g.setSegmentStatus('BD', 'BLOCKED');
    const r = router.route(g, 'A', 'D')!;
    expect(r.nodeIds).toEqual(['A', 'C', 'D']);
    expect(r.segmentIds).toEqual(['AC', 'CD']);
  });

  it('returns null when the target is unreachable', () => {
    const g = square();
    g.setSegmentStatus('BD', 'BLOCKED');
    g.setSegmentStatus('CD', 'BLOCKED');
    expect(router.route(g, 'A', 'D')).toBeNull();
  });

  it('accounts for traffic', () => {
    const g = new Graph();
    g.addNode({ id: 'A', lat: 12, lon: 77 });
    g.addNode({ id: 'B', lat: 12, lon: 77.01 });
    g.addNode({ id: 'C', lat: 12.01, lon: 77 });
    g.addNode({ id: 'D', lat: 12.01, lon: 77.01 });
    g.addSegment({ id: 'AB', source: 'A', dest: 'B', distanceKm: 2, speedLimitKmh: 60, trafficFactor: 2.0 });
    g.addSegment({ id: 'BD', source: 'B', dest: 'D', distanceKm: 2, speedLimitKmh: 60 });
    g.addSegment({ id: 'AC', source: 'A', dest: 'C', distanceKm: 3, speedLimitKmh: 60 });
    g.addSegment({ id: 'CD', source: 'C', dest: 'D', distanceKm: 2, speedLimitKmh: 60 });
    // via B: 2*2.0 + 2 = 6 min, via C: 3 + 2 = 5 min
    expect(router.route(g, 'A', 'D')!.nodeIds).toEqual(['A', 'C', 'D']);
  });
});

describe('A* vs Dijkstra', () => {
  it('agree on cost for a grid and A* expands no more nodes', () => {
    const g = new Graph();
    const N = 25;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) g.addNode({ id: `${r}-${c}`, lat: 12 + r * 0.01, lon: 77 + c * 0.01 });
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++) {
        if (c + 1 < N) g.addSegment({ id: `h${r}-${c}`, source: `${r}-${c}`, dest: `${r}-${c + 1}`, distanceKm: 1.1 + ((r * 7 + c * 3) % 5) * 0.05, speedLimitKmh: 40 + ((r + c) % 3) * 10 });
        if (r + 1 < N) g.addSegment({ id: `v${r}-${c}`, source: `${r}-${c}`, dest: `${r + 1}-${c}`, distanceKm: 1.1 + ((r * 5 + c * 11) % 5) * 0.05, speedLimitKmh: 40 + ((r * 2 + c) % 3) * 10 });
      }
    const a = new AStarRouter().route(g, '0-0', '24-24')!;
    const d = new DijkstraRouter().route(g, '0-0', '24-24')!;
    expect(a.travelMinutes).toBeCloseTo(d.travelMinutes, 6);
    expect(a.nodesExpanded).toBeLessThanOrEqual(d.nodesExpanded);
  });
});

describe('RoutePlanner', () => {
  it('snaps arbitrary points to the network and re-plans around blocked roads', () => {
    const g = square();
    const planner = new RoutePlanner(g);
    const from = { lat: 12.0001, lon: 77.0001 };
    const to = { lat: 12.0099, lon: 77.0099 };
    const r1 = planner.plan(from, to)!;
    expect(r1.nodeIds).toEqual(['A', 'B', 'D']);
    g.setSegmentStatus('BD', 'BLOCKED');
    const r2 = new RoutePlanner(g).plan(from, to)!;
    expect(r2.nodeIds).toEqual(['A', 'C', 'D']);
    expect(r2.points[0]).toEqual(from);
    expect(r2.points[r2.points.length - 1]).toEqual(to);
  });
});
