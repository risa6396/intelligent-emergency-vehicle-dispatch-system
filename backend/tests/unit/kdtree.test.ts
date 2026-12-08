import { KDTree } from '../../src/algorithms/kdtree/KDTree';
import { VehicleSpatialIndex } from '../../src/algorithms/kdtree/VehicleSpatialIndex';
import { haversineKm } from '../../src/algorithms/routing/geo';

const pts = [
  { id: 'A', lat: 10, lon: 20 },
  { id: 'B', lat: 15, lon: 25 },
  { id: 'C', lat: 11, lon: 21 },
  { id: 'D', lat: 30, lon: 40 },
];

describe('KDTree', () => {
  it('returns null / [] on an empty tree', () => {
    const t = new KDTree(12);
    expect(t.nearestNeighbor(1, 1)).toBeNull();
    expect(t.kNearestNeighbors(1, 1, 3)).toEqual([]);
    expect(t.radiusSearch(1, 1, 10)).toEqual([]);
  });

  it('finds the nearest neighbour', () => {
    const t = new KDTree(12, pts);
    expect(t.nearestNeighbor(10.3, 20.3)!.item.id).toBe('A');
  });

  it('finds the nearest vehicle from the spec example', () => {
    const t = new KDTree(12.97, [
      { id: 'A', lat: 12.9716, lon: 77.5946 },
      { id: 'B', lat: 12.975, lon: 77.59 },
      { id: 'C', lat: 12.965, lon: 77.6 },
    ]);
    expect(t.nearestNeighbor(12.972, 77.595)!.item.id).toBe('A');
  });

  it('returns k nearest in distance order', () => {
    const t = new KDTree(12, pts);
    expect(t.kNearestNeighbors(10.3, 20.3, 3).map((r) => r.item.id)).toEqual(['A', 'C', 'B']);
  });

  it('supports radius search', () => {
    const t = new KDTree(12, [
      { id: 'near', lat: 12.9716, lon: 77.5946 },
      { id: 'mid', lat: 12.99, lon: 77.5946 },
      { id: 'far', lat: 13.5, lon: 77.9 },
    ]);
    const ids = t.radiusSearch(12.9716, 77.5946, 5).map((r) => r.item.id);
    expect(ids).toEqual(['near', 'mid']);
  });

  it('handles insert, remove and update', () => {
    const t = new KDTree(12, pts);
    t.insert({ id: 'E', lat: 10.31, lon: 20.31 });
    expect(t.nearestNeighbor(10.3, 20.3)!.item.id).toBe('E');
    t.remove('E');
    expect(t.nearestNeighbor(10.3, 20.3)!.item.id).toBe('A');
    t.update({ id: 'D', lat: 10.3, lon: 20.3 });
    expect(t.nearestNeighbor(10.3, 20.3)!.item.id).toBe('D');
    expect(t.size).toBe(4);
    expect(t.remove('nope')).toBe(false);
  });

  it('applies filters during traversal', () => {
    const t = new KDTree<{ ok: boolean }>(12);
    t.build([
      { id: 'x', lat: 10, lon: 20, data: { ok: false } },
      { id: 'y', lat: 12, lon: 22, data: { ok: true } },
    ]);
    expect(t.nearestNeighbor(10, 20, (i) => i.data!.ok)!.item.id).toBe('y');
  });

  it('matches brute force on random data, including after many updates', () => {
    const rnd = mulberry(7);
    const t = new KDTree(12.97);
    const live = new Map<string, { lat: number; lon: number }>();
    for (let i = 0; i < 400; i++) {
      const p = { id: `v${i}`, lat: 12.8 + rnd() * 0.3, lon: 77.4 + rnd() * 0.4 };
      t.insert(p);
      live.set(p.id, p);
    }
    for (let i = 0; i < 600; i++) {
      const id = `v${Math.floor(rnd() * 400)}`;
      if (rnd() < 0.2) {
        t.remove(id);
        live.delete(id);
      } else {
        const p = { id, lat: 12.8 + rnd() * 0.3, lon: 77.4 + rnd() * 0.4 };
        t.update(p);
        live.set(id, p);
      }
    }
    expect(t.size).toBe(live.size);
    for (let q = 0; q < 50; q++) {
      const lat = 12.8 + rnd() * 0.3;
      const lon = 77.4 + rnd() * 0.4;
      const brute = [...live.entries()]
        .map(([id, p]) => ({ id, d: Math.hypot((p.lat - lat) * 110.574, (p.lon - lon) * 111.32 * Math.cos((12.97 * Math.PI) / 180)) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 5)
        .map((r) => r.id);
      expect(t.kNearestNeighbors(lat, lon, 5).map((r) => r.item.id)).toEqual(brute);
    }
  });
});

describe('VehicleSpatialIndex', () => {
  it('filters by type and status and follows moving vehicles', () => {
    const idx = new VehicleSpatialIndex();
    idx.load([
      { id: 'amb1', lat: 12.97, lon: 77.59, type: 'AMBULANCE', status: 'AVAILABLE' },
      { id: 'amb2', lat: 12.98, lon: 77.6, type: 'AMBULANCE', status: 'DISPATCHED' },
      { id: 'fire1', lat: 12.9701, lon: 77.5901, type: 'FIRE_TRUCK', status: 'AVAILABLE' },
    ]);
    const f = (v: { type: string; status: string }) => v.type === 'AMBULANCE' && v.status === 'AVAILABLE';
    expect(idx.nearest(12.97, 77.59, 1, f)[0].item.id).toBe('amb1');
    idx.upsert({ id: 'amb2', lat: 12.9702, lon: 77.5902, type: 'AMBULANCE', status: 'AVAILABLE' });
    expect(idx.nearest(12.9702, 77.5902, 1, f)[0].item.id).toBe('amb2');
    expect(haversineKm({ lat: 12.97, lon: 77.59 }, { lat: 12.97, lon: 77.59 })).toBe(0);
  });
});

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
