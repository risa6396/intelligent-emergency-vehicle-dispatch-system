import { Graph } from '../graph/Graph';
import { KDTree } from '../kdtree/KDTree';
import { AStarRouter } from './AStarRouter';
import { DijkstraRouter } from './DijkstraRouter';
import { LatLng, haversineKm } from './geo';
import { RoutingAlgorithm } from './pathSearch';

export interface PlannedRoute {
  algorithm: RoutingAlgorithm;
  distanceKm: number;
  /** Traffic-adjusted driving time including the off-network legs at both ends. */
  travelMinutes: number;
  avgTrafficFactor: number;
  nodeIds: string[];
  segmentIds: string[];
  points: LatLng[];
  nodesExpanded: number;
}

/** Off-network speed used for the leg between an arbitrary point and its nearest road node. */
const ACCESS_SPEED_KMH = 25;

/**
 * Connects arbitrary coordinates to the road graph: snaps both ends to the nearest road node
 * (via a KD-Tree of nodes), runs A* or Dijkstra between them, and stitches the access legs on.
 */
export class RoutePlanner {
  private readonly nodeIndex: KDTree;
  private readonly astar = new AStarRouter();
  private readonly dijkstra = new DijkstraRouter();

  constructor(readonly graph: Graph) {
    const nodes = Array.from(graph.nodes.values());
    this.nodeIndex = new KDTree(
      nodes.length ? nodes[0].lat : 12.9716,
      nodes.map((n) => ({ id: n.id, lat: n.lat, lon: n.lon })),
    );
  }

  plan(from: LatLng, to: LatLng, algorithm: RoutingAlgorithm = 'A_STAR'): PlannedRoute | null {
    const a = this.nodeIndex.nearestNeighbor(from.lat, from.lon);
    const b = this.nodeIndex.nearestNeighbor(to.lat, to.lon);
    if (!a || !b) return null;
    const router = algorithm === 'A_STAR' ? this.astar : this.dijkstra;
    const path = router.route(this.graph, a.item.id, b.item.id);
    if (!path) return null;

    const first = this.graph.nodes.get(a.item.id)!;
    const last = this.graph.nodes.get(b.item.id)!;
    const accessKm = haversineKm(from, first) + haversineKm(last, to);
    const nodePoints = path.nodeIds.map((id) => {
      const n = this.graph.nodes.get(id)!;
      return { lat: n.lat, lon: n.lon };
    });
    return {
      algorithm,
      distanceKm: path.distanceKm + accessKm,
      travelMinutes: path.travelMinutes + (accessKm / ACCESS_SPEED_KMH) * 60,
      avgTrafficFactor: path.avgTrafficFactor,
      nodeIds: path.nodeIds,
      segmentIds: path.segmentIds,
      points: [{ lat: from.lat, lon: from.lon }, ...nodePoints, { lat: to.lat, lon: to.lon }],
      nodesExpanded: path.nodesExpanded,
    };
  }
}
