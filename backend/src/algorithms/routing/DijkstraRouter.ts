import { Graph } from '../graph/Graph';
import { PathResult, searchPath } from './pathSearch';

/** Dijkstra with a binary heap: O((V + E) log V). Blocked roads are skipped. */
export class DijkstraRouter {
  route(graph: Graph, sourceId: string, targetId: string): PathResult | null {
    return searchPath(graph, sourceId, targetId, false);
  }
}
