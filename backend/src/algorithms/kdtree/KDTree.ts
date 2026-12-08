import { LatLng } from '../routing/geo';

export interface KDItem<T = unknown> extends LatLng {
  id: string;
  data?: T;
}

export interface KDResult<T = unknown> {
  item: KDItem<T>;
  distanceKm: number;
}

export class KDNode<T = unknown> {
  left: KDNode<T> | null = null;
  right: KDNode<T> | null = null;
  deleted = false;
  constructor(public item: KDItem<T>, public x: number, public y: number, public axis: 0 | 1) {}
}

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON_AT_EQUATOR = 111.32;

/**
 * 2-D KD-Tree over (latitude, longitude).
 *
 * Coordinates are projected to a local planar km grid (equirectangular projection around
 * `refLat`) so that splits and pruning use real distances instead of raw degrees.
 *
 * Complexity (n = live points):
 *   build            O(n log n)
 *   insert           O(log n) average, O(n) worst case
 *   remove           O(1) (lazy tombstone) + amortised rebuild cost
 *   nearest / kNN    O(log n) average, O(n) worst case
 *   radius search    O(sqrt(n) + m) average for m results
 *
 * Removal is lazy: nodes are tombstoned and the tree is rebuilt balanced once tombstones or
 * inserts since the last rebuild pass a threshold. This keeps frequent vehicle position
 * updates cheap while preventing the tree from degrading.
 */
export class KDTree<T = unknown> {
  private root: KDNode<T> | null = null;
  private readonly index = new Map<string, KDNode<T>>();
  private tombstones = 0;
  private insertsSinceBuild = 0;
  private readonly kmPerLon: number;

  constructor(refLat = 12.9716, items: KDItem<T>[] = []) {
    this.kmPerLon = KM_PER_DEG_LON_AT_EQUATOR * Math.cos((refLat * Math.PI) / 180);
    if (items.length) this.build(items);
  }

  get size(): number {
    return this.index.size;
  }

  has(id: string): boolean {
    return this.index.has(id);
  }

  get(id: string): KDItem<T> | undefined {
    return this.index.get(id)?.item;
  }

  private px(lon: number) {
    return lon * this.kmPerLon;
  }
  private py(lat: number) {
    return lat * KM_PER_DEG_LAT;
  }

  /** Replace the tree contents with a balanced tree built from `items`. */
  build(items: KDItem<T>[]): void {
    this.index.clear();
    const nodes = items.map((it) => {
      const n = new KDNode<T>(it, this.px(it.lon), this.py(it.lat), 0);
      this.index.set(it.id, n);
      return n;
    });
    this.root = this.buildRec(nodes, 0);
    this.tombstones = 0;
    this.insertsSinceBuild = 0;
  }

  private buildRec(nodes: KDNode<T>[], depth: number): KDNode<T> | null {
    if (nodes.length === 0) return null;
    const axis = (depth % 2) as 0 | 1;
    nodes.sort((a, b) => (axis === 0 ? a.x - b.x : a.y - b.y));
    const mid = nodes.length >> 1;
    const node = nodes[mid];
    node.axis = axis;
    node.deleted = false;
    node.left = this.buildRec(nodes.slice(0, mid), depth + 1);
    node.right = this.buildRec(nodes.slice(mid + 1), depth + 1);
    return node;
  }

  private rebuild(): void {
    const live = Array.from(this.index.values());
    live.forEach((n) => {
      n.left = null;
      n.right = null;
    });
    this.root = this.buildRec(live, 0);
    this.tombstones = 0;
    this.insertsSinceBuild = 0;
  }

  insert(item: KDItem<T>): void {
    if (this.index.has(item.id)) {
      this.update(item);
      return;
    }
    const node = new KDNode<T>(item, this.px(item.lon), this.py(item.lat), 0);
    this.index.set(item.id, node);
    if (!this.root) {
      this.root = node;
      return;
    }
    let cur = this.root;
    let depth = 0;
    for (;;) {
      const goLeft = depth % 2 === 0 ? node.x < cur.x : node.y < cur.y;
      const next = goLeft ? cur.left : cur.right;
      if (!next) {
        node.axis = ((depth + 1) % 2) as 0 | 1;
        if (goLeft) cur.left = node;
        else cur.right = node;
        break;
      }
      cur = next;
      depth++;
    }
    this.insertsSinceBuild++;
    if (this.insertsSinceBuild > Math.max(64, this.index.size)) this.rebuild();
  }

  remove(id: string): boolean {
    const node = this.index.get(id);
    if (!node) return false;
    node.deleted = true;
    this.index.delete(id);
    this.tombstones++;
    if (this.tombstones > Math.max(32, this.index.size * 0.5)) this.rebuild();
    return true;
  }

  /** Move a point (or just refresh its payload when the position is unchanged). */
  update(item: KDItem<T>): void {
    const existing = this.index.get(item.id);
    if (existing && existing.item.lat === item.lat && existing.item.lon === item.lon) {
      existing.item = item;
      return;
    }
    if (existing) this.remove(item.id);
    this.insert(item);
  }

  /** k nearest live points, optionally restricted by `filter` (applied during traversal). */
  kNearestNeighbors(lat: number, lon: number, k: number, filter?: (item: KDItem<T>) => boolean): KDResult<T>[] {
    if (k <= 0 || !this.root) return [];
    const qx = this.px(lon);
    const qy = this.py(lat);
    const best: { node: KDNode<T>; d2: number }[] = [];

    const visit = (n: KDNode<T> | null): void => {
      if (!n) return;
      if (!n.deleted && (!filter || filter(n.item))) {
        const d2 = (n.x - qx) ** 2 + (n.y - qy) ** 2;
        if (best.length < k || d2 < best[best.length - 1].d2) {
          let i = best.length;
          while (i > 0 && best[i - 1].d2 > d2) i--;
          best.splice(i, 0, { node: n, d2 });
          if (best.length > k) best.pop();
        }
      }
      const diff = n.axis === 0 ? qx - n.x : qy - n.y;
      const near = diff < 0 ? n.left : n.right;
      const far = diff < 0 ? n.right : n.left;
      visit(near);
      if (best.length < k || diff * diff <= best[best.length - 1].d2) visit(far);
    };
    visit(this.root);
    return best.map((b) => ({ item: b.node.item, distanceKm: Math.sqrt(b.d2) }));
  }

  nearestNeighbor(lat: number, lon: number, filter?: (item: KDItem<T>) => boolean): KDResult<T> | null {
    return this.kNearestNeighbors(lat, lon, 1, filter)[0] ?? null;
  }

  /** All live points within `radiusKm`, sorted by distance. */
  radiusSearch(lat: number, lon: number, radiusKm: number, filter?: (item: KDItem<T>) => boolean): KDResult<T>[] {
    const out: KDResult<T>[] = [];
    if (!this.root || radiusKm < 0) return out;
    const qx = this.px(lon);
    const qy = this.py(lat);
    const r2 = radiusKm * radiusKm;
    const visit = (n: KDNode<T> | null): void => {
      if (!n) return;
      if (!n.deleted && (!filter || filter(n.item))) {
        const d2 = (n.x - qx) ** 2 + (n.y - qy) ** 2;
        if (d2 <= r2) out.push({ item: n.item, distanceKm: Math.sqrt(d2) });
      }
      const diff = n.axis === 0 ? qx - n.x : qy - n.y;
      const near = diff < 0 ? n.left : n.right;
      const far = diff < 0 ? n.right : n.left;
      visit(near);
      if (diff * diff <= r2) visit(far);
    };
    visit(this.root);
    return out.sort((a, b) => a.distanceKm - b.distanceKm);
  }
}
