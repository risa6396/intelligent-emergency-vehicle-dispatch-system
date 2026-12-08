import { Graph, GraphEdge } from '../graph/Graph';
import { MinHeap } from '../../utils/MinHeap';
import { haversineKm } from './geo';

export type RoutingAlgorithm = 'A_STAR' | 'DIJKSTRA';

export interface PathResult {
  algorithm: RoutingAlgorithm;
  nodeIds: string[];
  segmentIds: string[];
  distanceKm: number;
  travelMinutes: number;
  /** Distance-weighted average traffic factor along the path (1 = free flow). */
  avgTrafficFactor: number;
  nodesExpanded: number;
}

/**
 * Shared best-first search. With `useHeuristic = false` this is Dijkstra, with `true` it is A*.
 *
 * Heuristic: straight-line distance / fastest speed in the graph, in minutes. Every edge costs at
 * least (its length / max speed) minutes and an edge is never shorter than the straight line
 * between its endpoints, so the heuristic is admissible and consistent: A* returns the same
 * optimal cost as Dijkstra while expanding fewer nodes.
 */
export function searchPath(graph: Graph, source: string, target: string, useHeuristic: boolean): PathResult | null {
  const algorithm: RoutingAlgorithm = useHeuristic ? 'A_STAR' : 'DIJKSTRA';
  const dst = graph.nodes.get(target);
  if (!graph.nodes.get(source) || !dst) return null;

  const h = (id: string): number => {
    if (!useHeuristic) return 0;
    const n = graph.nodes.get(id)!;
    return (haversineKm(n, dst) / graph.maxSpeedKmh) * 60;
  };

  const best = new Map<string, number>([[source, 0]]);
  const prev = new Map<string, GraphEdge>();
  const closed = new Set<string>();
  const heap = new MinHeap<string>();
  heap.push(source, h(source));
  let expanded = 0;

  while (heap.size > 0) {
    const { value: u } = heap.pop()!;
    if (closed.has(u)) continue;
    closed.add(u);
    expanded++;
    if (u === target) break;
    const gu = best.get(u)!;
    for (const e of graph.neighbors(u)) {
      if (e.status === 'BLOCKED' || closed.has(e.to)) continue;
      const g = gu + Graph.cost(e);
      if (g < (best.get(e.to) ?? Infinity)) {
        best.set(e.to, g);
        prev.set(e.to, e);
        heap.push(e.to, g + h(e.to));
      }
    }
  }

  if (!closed.has(target)) return null;

  const edges: GraphEdge[] = [];
  for (let cur = target; cur !== source; ) {
    const e = prev.get(cur)!;
    edges.push(e);
    cur = e.from;
  }
  edges.reverse();

  const distanceKm = edges.reduce((s, e) => s + e.distanceKm, 0);
  const travelMinutes = edges.reduce((s, e) => s + Graph.cost(e), 0);
  const weighted = edges.reduce((s, e) => s + e.trafficFactor * e.distanceKm, 0);
  return {
    algorithm,
    nodeIds: [source, ...edges.map((e) => e.to)],
    segmentIds: edges.map((e) => e.segmentId),
    distanceKm,
    travelMinutes,
    avgTrafficFactor: distanceKm > 0 ? weighted / distanceKm : 1,
    nodesExpanded: expanded,
  };
}
