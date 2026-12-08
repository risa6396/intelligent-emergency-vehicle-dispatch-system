export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';

export interface DispatchWeights {
  distance: number;
  eta: number;
  capability: number;
  traffic: number;
  workload: number;
}

export interface CandidateRoute {
  distanceKm: number;
  etaMinutes: number;
  avgTrafficFactor: number;
  algorithm: string;
}

export interface DispatchCandidate {
  id: string;
  code: string;
  name: string;
  type: string;
  status: string;
  capabilities: string[];
  /** Assignments handled in the recent workload window (see dispatch service). */
  workloadCount: number;
  route: CandidateRoute | null;
  straightLineKm: number;
}

export interface IncidentNeed {
  severity: Severity;
  requiredCapabilities: string[];
  preferredCapabilities: string[];
}

export interface Contributions {
  distance: number;
  eta: number;
  capability: number;
  traffic: number;
  workload: number;
}

export interface RankedCandidate {
  rank: number;
  candidate: DispatchCandidate;
  /** Lower is better. */
  score: number;
  normalized: Contributions;
  contributions: Contributions;
  matchedPreferred: string[];
  explanation: string[];
}

export interface RejectedCandidate {
  candidate: DispatchCandidate;
  reasons: string[];
}

export interface RankingResult {
  ranked: RankedCandidate[];
  rejected: RejectedCandidate[];
}

/** Critical emergencies weigh capability fit more heavily, so the closest vehicle is not always chosen. */
export const SEVERITY_CAPABILITY_MULTIPLIER: Record<Severity, number> = {
  CRITICAL: 3,
  HIGH: 2,
  MEDIUM: 1,
  LOW: 1,
  ROUTINE: 1,
};

export const DEFAULT_WEIGHTS: DispatchWeights = { distance: 0.3, eta: 0.35, capability: 0.2, traffic: 0.1, workload: 0.05 };

const DISPATCHABLE = new Set(['AVAILABLE', 'RETURNING']);

export function capabilityLabel(code: string): string {
  return code
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

const norm = (value: number, max: number) => (max > 0 ? value / max : 0);

/**
 * Scores suitable vehicles (lower = better):
 *
 *   score = wD*dist/maxDist + wE*eta/maxEta + wC*m*capPenalty + wT*trafficPenalty + wW*workloadPenalty
 *
 * where m is a severity multiplier on the capability weight, capPenalty is the fraction of the
 * incident's preferred capabilities the vehicle lacks, trafficPenalty is (avgFactor-1) clamped
 * to [0,1], and workloadPenalty grows with recent assignments (and when still returning).
 * Weights are normalised to sum to 1. Complexity: O(k log k) for k candidates.
 */
export class DispatchEngine {
  rank(need: IncidentNeed, candidates: DispatchCandidate[], rawWeights: DispatchWeights): RankingResult {
    const rejected: RejectedCandidate[] = [];
    const suitable: DispatchCandidate[] = [];

    for (const c of candidates) {
      const reasons: string[] = [];
      if (!DISPATCHABLE.has(c.status)) reasons.push(`Status is ${c.status}`);
      const missing = need.requiredCapabilities.filter((r) => !c.capabilities.includes(r));
      if (missing.length) reasons.push(`Missing required capability: ${missing.map(capabilityLabel).join(', ')}`);
      if (!c.route && !missing.length) reasons.push('No available route to the incident');
      if (reasons.length) rejected.push({ candidate: c, reasons });
      else suitable.push(c);
    }
    if (suitable.length === 0) return { ranked: [], rejected };

    const total = Object.values(rawWeights).reduce((s, w) => s + w, 0) || 1;
    const w: DispatchWeights = {
      distance: rawWeights.distance / total,
      eta: rawWeights.eta / total,
      capability: rawWeights.capability / total,
      traffic: rawWeights.traffic / total,
      workload: rawWeights.workload / total,
    };
    const capMultiplier = SEVERITY_CAPABILITY_MULTIPLIER[need.severity];
    const maxDist = Math.max(...suitable.map((c) => c.route!.distanceKm));
    const maxEta = Math.max(...suitable.map((c) => c.route!.etaMinutes));

    const scored = suitable.map((c) => {
      const matchedPreferred = need.preferredCapabilities.filter((p) => c.capabilities.includes(p));
      const capPenalty = need.preferredCapabilities.length
        ? 1 - matchedPreferred.length / need.preferredCapabilities.length
        : 0;
      const trafficPenalty = Math.min(1, Math.max(0, c.route!.avgTrafficFactor - 1));
      const workloadPenalty = Math.min(1, Math.min(c.workloadCount, 3) / 3 + (c.status === 'RETURNING' ? 0.5 : 0));
      const normalized: Contributions = {
        distance: norm(c.route!.distanceKm, maxDist),
        eta: norm(c.route!.etaMinutes, maxEta),
        capability: capPenalty,
        traffic: trafficPenalty,
        workload: workloadPenalty,
      };
      const contributions: Contributions = {
        distance: w.distance * normalized.distance,
        eta: w.eta * normalized.eta,
        capability: w.capability * capMultiplier * normalized.capability,
        traffic: w.traffic * normalized.traffic,
        workload: w.workload * normalized.workload,
      };
      const score = Object.values(contributions).reduce((s, v) => s + v, 0);
      return { candidate: c, score, normalized, contributions, matchedPreferred };
    });

    scored.sort((a, b) => a.score - b.score || a.candidate.route!.etaMinutes - b.candidate.route!.etaMinutes);

    const closestId = [...suitable].sort((a, b) => a.route!.distanceKm - b.route!.distanceKm)[0].id;
    const fastestId = [...suitable].sort((a, b) => a.route!.etaMinutes - b.route!.etaMinutes)[0].id;

    const ranked = scored.map((s, i): RankedCandidate => ({
      rank: i + 1,
      ...s,
      explanation: this.explain(s.candidate, s.matchedPreferred, need, closestId, fastestId, suitable.length),
    }));
    return { ranked, rejected };
  }

  private explain(
    c: DispatchCandidate,
    matched: string[],
    need: IncidentNeed,
    closestId: string,
    fastestId: string,
    suitableCount: number,
  ): string[] {
    const r = c.route!;
    const lines: string[] = [];
    lines.push(`${r.distanceKm.toFixed(1)} km from the incident by road`);
    lines.push(`ETA of ${Math.max(1, Math.round(r.etaMinutes))} minutes`);
    if (need.requiredCapabilities.length)
      lines.push(`Meets required capability: ${need.requiredCapabilities.map(capabilityLabel).join(', ')}`);
    if (need.preferredCapabilities.length) {
      if (matched.length === need.preferredCapabilities.length)
        lines.push(`Has preferred capability: ${matched.map(capabilityLabel).join(', ')}`);
      else if (matched.length)
        lines.push(`Has some preferred capability: ${matched.map(capabilityLabel).join(', ')}`);
      else lines.push('Has none of the preferred capabilities');
    }
    lines.push(c.status === 'AVAILABLE' ? 'Currently available' : 'Returning to service, can be redirected');
    lines.push(
      c.workloadCount === 0
        ? 'No recent assignments'
        : `${c.workloadCount} recent assignment${c.workloadCount > 1 ? 's' : ''}`,
    );
    const f = r.avgTrafficFactor;
    lines.push(f < 1.1 ? 'Low traffic on route' : f < 1.35 ? 'Moderate traffic on route' : 'Heavy traffic on route');
    if (suitableCount > 1) {
      if (c.id === closestId) lines.push('Closest suitable vehicle');
      else if (c.id === fastestId) lines.push('Fastest suitable vehicle, though not the closest');
      else if (matched.length) lines.push('Chosen over closer vehicles because of better capability fit');
    }
    return lines;
  }
}
