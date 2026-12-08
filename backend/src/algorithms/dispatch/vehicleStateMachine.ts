export type VehicleStatus =
  | 'AVAILABLE'
  | 'DISPATCHED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'RETURNING'
  | 'OFFLINE'
  | 'MAINTENANCE';

/** Allowed transitions. Anything not listed is rejected. */
export const VEHICLE_TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  AVAILABLE: ['DISPATCHED', 'OFFLINE', 'MAINTENANCE'],
  DISPATCHED: ['EN_ROUTE', 'AVAILABLE'], // AVAILABLE = dispatch cancelled before departure
  EN_ROUTE: ['ARRIVED', 'RETURNING'], // RETURNING = dispatch cancelled while driving
  ARRIVED: ['RETURNING'],
  RETURNING: ['AVAILABLE', 'DISPATCHED', 'OFFLINE', 'MAINTENANCE'],
  OFFLINE: ['AVAILABLE', 'MAINTENANCE'],
  MAINTENANCE: ['AVAILABLE', 'OFFLINE'],
};

export function canTransition(from: VehicleStatus, to: VehicleStatus): boolean {
  return VEHICLE_TRANSITIONS[from]?.includes(to) ?? false;
}

export class InvalidTransitionError extends Error {
  constructor(public from: string, public to: string) {
    super(`Invalid vehicle status transition: ${from} -> ${to}`);
  }
}

export function assertTransition(from: VehicleStatus, to: VehicleStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
