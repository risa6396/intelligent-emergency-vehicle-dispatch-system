import { Graph } from '../graph/Graph';
import { PathResult, searchPath } from './pathSearch';

/** A* with a geographic-distance heuristic. Blocked roads are skipped, traffic scales edge cost. */
export class AStarRouter {
  route(graph: Graph, sourceId: string, targetId: string): PathResult | null {
    return searchPath(graph, sourceId, targetId, true);
  }
}
