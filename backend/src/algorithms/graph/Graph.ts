export type RoadStatus = 'OPEN' | 'BLOCKED';

export interface GraphNode {
  id: string;
  lat: number;
  lon: number;
  name?: string;
}

export interface GraphEdge {
  /** Unique edge id. A bidirectional segment yields `<id>` and `<id>:rev`. */
  id: string;
  /** Database RoadSegment id this edge belongs to. */
  segmentId: string;
  from: string;
  to: string;
  distanceKm: number;
  speedLimitKmh: number;
  baseTimeMin: number;
  trafficFactor: number;
  status: RoadStatus;
}

export interface SegmentInput {
  id: string;
  source: string;
  dest: string;
  distanceKm: number;
  speedLimitKmh: number;
  baseTimeMin?: number;
  trafficFactor?: number;
  status?: RoadStatus;
  bidirectional?: boolean;
}

/** Weighted directed graph stored as adjacency lists. */
export class Graph {
  readonly nodes = new Map<string, GraphNode>();
  private readonly adj = new Map<string, GraphEdge[]>();
  maxSpeedKmh = 1;

  addNode(node: GraphNode): void {
    this.nodes.set(node.id, node);
    if (!this.adj.has(node.id)) this.adj.set(node.id, []);
  }

  addSegment(s: SegmentInput): void {
    const base = s.baseTimeMin ?? (s.distanceKm / s.speedLimitKmh) * 60;
    const make = (id: string, from: string, to: string): GraphEdge => ({
      id,
      segmentId: s.id,
      from,
      to,
      distanceKm: s.distanceKm,
      speedLimitKmh: s.speedLimitKmh,
      baseTimeMin: base,
      trafficFactor: s.trafficFactor ?? 1,
      status: s.status ?? 'OPEN',
    });
    this.push(make(s.id, s.source, s.dest));
    if (s.bidirectional !== false) this.push(make(`${s.id}:rev`, s.dest, s.source));
    this.maxSpeedKmh = Math.max(this.maxSpeedKmh, s.speedLimitKmh);
  }

  private push(e: GraphEdge): void {
    if (!this.adj.has(e.from)) this.adj.set(e.from, []);
    this.adj.get(e.from)!.push(e);
  }

  neighbors(nodeId: string): GraphEdge[] {
    return this.adj.get(nodeId) ?? [];
  }

  /** Travel cost in minutes: base time scaled by the traffic factor. */
  static cost(e: GraphEdge): number {
    return e.baseTimeMin * e.trafficFactor;
  }

  setSegmentStatus(segmentId: string, status: RoadStatus): void {
    for (const edges of this.adj.values()) for (const e of edges) if (e.segmentId === segmentId) e.status = status;
  }

  get nodeCount(): number {
    return this.nodes.size;
  }
}
