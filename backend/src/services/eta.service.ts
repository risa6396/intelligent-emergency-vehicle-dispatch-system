import { PlannedRoute } from '../algorithms/routing/RoutePlanner';

export interface EtaEstimate {
  etaMinutes: number;
  breakdown: { driving: number; intersections: number };
}

/**
 * Replaceable ETA strategy. A future ML model (e.g. a FastAPI service predicting response time)
 * only needs to implement this interface; the dispatch pipeline depends on the interface alone.
 */
export interface EtaEstimator {
  estimate(route: Pick<PlannedRoute, 'travelMinutes' | 'segmentIds'>, ctx?: { vehicleSpeedKmh?: number }): EtaEstimate;
}

const INTERSECTION_DELAY_MIN = 0.1;

/**
 * Rule-based ETA: traffic-adjusted travel time (already folded into route.travelMinutes via
 * baseTime x trafficFactor) plus a small delay per intersection to reflect route complexity.
 */
export class RuleBasedEtaService implements EtaEstimator {
  estimate(route: Pick<PlannedRoute, 'travelMinutes' | 'segmentIds'>): EtaEstimate {
    const intersections = Math.max(0, route.segmentIds.length - 1) * INTERSECTION_DELAY_MIN;
    return {
      etaMinutes: route.travelMinutes + intersections,
      breakdown: { driving: route.travelMinutes, intersections },
    };
  }
}

export const etaService: EtaEstimator = new RuleBasedEtaService();
