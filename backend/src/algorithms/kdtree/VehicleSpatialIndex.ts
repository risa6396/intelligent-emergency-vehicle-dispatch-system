import { KDItem, KDResult, KDTree } from './KDTree';

export interface IndexedVehicle {
  type: string;
  status: string;
}

export interface VehiclePoint {
  id: string;
  lat: number;
  lon: number;
  type: string;
  status: string;
}

/** Application-level spatial index for vehicles. Updated on every position/status change. */
export class VehicleSpatialIndex {
  private tree: KDTree<IndexedVehicle>;

  constructor(refLat = 12.9716) {
    this.tree = new KDTree<IndexedVehicle>(refLat);
  }

  get size(): number {
    return this.tree.size;
  }

  load(vehicles: VehiclePoint[]): void {
    this.tree.build(vehicles.map(toItem));
  }

  upsert(v: VehiclePoint): void {
    this.tree.update(toItem(v));
  }

  remove(id: string): void {
    this.tree.remove(id);
  }

  nearest(lat: number, lon: number, k: number, filter?: (v: IndexedVehicle) => boolean): KDResult<IndexedVehicle>[] {
    return this.tree.kNearestNeighbors(lat, lon, k, filter ? (it) => filter(it.data!) : undefined);
  }

  within(lat: number, lon: number, radiusKm: number, filter?: (v: IndexedVehicle) => boolean): KDResult<IndexedVehicle>[] {
    return this.tree.radiusSearch(lat, lon, radiusKm, filter ? (it) => filter(it.data!) : undefined);
  }
}

function toItem(v: VehiclePoint): KDItem<IndexedVehicle> {
  return { id: v.id, lat: v.lat, lon: v.lon, data: { type: v.type, status: v.status } };
}
