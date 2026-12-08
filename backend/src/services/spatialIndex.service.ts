import { VehicleSpatialIndex } from '../algorithms/kdtree/VehicleSpatialIndex';
import { vehicleRepository } from '../repositories/vehicle.repository';

/** Process-wide KD-Tree of vehicles. Rebuilt from PostgreSQL at start-up, then kept in sync incrementally. */
export const spatialIndex = new VehicleSpatialIndex();

export async function loadSpatialIndex(): Promise<number> {
  const vehicles = await vehicleRepository.coordinates();
  spatialIndex.load(vehicles);
  return spatialIndex.size;
}
