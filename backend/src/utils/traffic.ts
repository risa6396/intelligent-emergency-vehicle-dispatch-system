export type TrafficLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';

/** adjustedTime = baseTime x factor */
export const TRAFFIC_FACTORS: Record<TrafficLevel, number> = {
  LOW: 1.0,
  MODERATE: 1.2,
  HIGH: 1.5,
  SEVERE: 2.0,
};

export function trafficLabel(avgFactor: number): 'low' | 'moderate' | 'high' | 'severe' {
  if (avgFactor < 1.1) return 'low';
  if (avgFactor < 1.35) return 'moderate';
  if (avgFactor < 1.75) return 'high';
  return 'severe';
}
