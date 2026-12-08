import { prisma } from '../config/prisma';
import { Graph } from '../algorithms/graph/Graph';
import { LatLng } from '../algorithms/routing/geo';
import { PlannedRoute, RoutePlanner } from '../algorithms/routing/RoutePlanner';
import { RoutingAlgorithm } from '../algorithms/routing/pathSearch';
import { AppError } from '../errors/AppError';
import { trafficLabel } from '../utils/traffic';
import { etaService } from './eta.service';

export interface RouteDTO extends PlannedRoute {
  etaMinutes: number;
  traffic: 'low' | 'moderate' | 'high' | 'severe';
}

let planner: RoutePlanner | null = null;
let loading: Promise<RoutePlanner> | null = null;

async function buildPlanner(): Promise<RoutePlanner> {
  const [nodes, segments] = await Promise.all([prisma.roadNode.findMany(), prisma.roadSegment.findMany()]);
  const g = new Graph();
  nodes.forEach((n) => g.addNode({ id: n.id, lat: n.lat, lon: n.lon, name: n.name }));
  segments.forEach((s) =>
    g.addSegment({
      id: s.id,
      source: s.sourceId,
      dest: s.destId,
      distanceKm: s.distanceKm,
      speedLimitKmh: s.speedLimitKmh,
      baseTimeMin: s.baseTimeMin,
      trafficFactor: s.trafficFactor,
      status: s.status,
      bidirectional: s.bidirectional,
    }),
  );
  return new RoutePlanner(g);
}

async function getPlanner(): Promise<RoutePlanner> {
  if (planner) return planner;
  if (!loading) loading = buildPlanner().then((p) => ((planner = p), (loading = null), p));
  return loading;
}

function toDTO(r: PlannedRoute): RouteDTO {
  return { ...r, etaMinutes: etaService.estimate(r).etaMinutes, traffic: trafficLabel(r.avgTrafficFactor) };
}

export const routeService = {
  /** Call after any road, traffic or status change so the next route uses fresh data. */
  invalidate(): void {
    planner = null;
  },

  async tryCalculate(from: LatLng, to: LatLng, algorithm: RoutingAlgorithm = 'A_STAR'): Promise<RouteDTO | null> {
    const p = await getPlanner();
    const r = p.plan(from, to, algorithm);
    return r ? toDTO(r) : null;
  },

  async calculate(from: LatLng, to: LatLng, algorithm: RoutingAlgorithm = 'A_STAR'): Promise<RouteDTO> {
    const r = await this.tryCalculate(from, to, algorithm);
    if (!r) throw new AppError(422, 'ROUTE_NOT_FOUND', 'No open route connects these two locations');
    return r;
  },

  /** Best route with A*, the same query with Dijkstra (for comparison) and a detour that avoids the busiest leg. */
  async alternatives(from: LatLng, to: LatLng) {
    const p = await getPlanner();
    const primary = await this.calculate(from, to, 'A_STAR');
    const dijkstra = await this.calculate(from, to, 'DIJKSTRA');
    let detour: RouteDTO | null = null;
    let longest: string | undefined;
    let longestKm = -1;
    primary.segmentIds.forEach((segId, i) => {
      const edge = p.graph.neighbors(primary.nodeIds[i]).find((e) => e.segmentId === segId);
      if (edge && edge.distanceKm > longestKm) {
        longestKm = edge.distanceKm;
        longest = segId;
      }
    });
    if (longest) {
      // Graph is mutated and restored synchronously, so no other request can observe the block.
      p.graph.setSegmentStatus(longest, 'BLOCKED');
      const r = p.plan(from, to, 'A_STAR');
      p.graph.setSegmentStatus(longest, 'OPEN');
      if (r && r.segmentIds.join() !== primary.segmentIds.join()) detour = toDTO(r);
    }
    return { primary, dijkstra, detour };
  },
};
