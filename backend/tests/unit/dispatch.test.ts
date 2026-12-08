import { DEFAULT_WEIGHTS, DispatchCandidate, DispatchEngine } from '../../src/algorithms/dispatch/DispatchEngine';
import { InvalidTransitionError, assertTransition, canTransition } from '../../src/algorithms/dispatch/vehicleStateMachine';
import { deriveNeed, suggestSeverity } from '../../src/algorithms/dispatch/requirements';
import { RuleBasedEtaService } from '../../src/services/eta.service';

const cand = (id: string, km: number, eta: number, caps: string[], extra: Partial<DispatchCandidate> = {}): DispatchCandidate => ({
  id,
  code: id,
  name: `Ambulance ${id}`,
  type: 'AMBULANCE',
  status: 'AVAILABLE',
  capabilities: caps,
  workloadCount: 0,
  straightLineKm: km,
  route: { distanceKm: km, etaMinutes: eta, avgTrafficFactor: 1, algorithm: 'A_STAR' },
  ...extra,
});

describe('DispatchEngine', () => {
  const engine = new DispatchEngine();
  const A = cand('A', 2, 5, ['BASIC_LIFE_SUPPORT', 'ADVANCED_LIFE_SUPPORT']);
  const B = cand('B', 1, 3, ['BASIC_LIFE_SUPPORT']);

  it('the closest vehicle is not necessarily the best: critical cardiac prefers ALS', () => {
    const need = { severity: 'CRITICAL' as const, requiredCapabilities: [], preferredCapabilities: ['ADVANCED_LIFE_SUPPORT'] };
    const { ranked } = engine.rank(need, [A, B], DEFAULT_WEIGHTS);
    expect(ranked[0].candidate.id).toBe('A');
    expect(ranked[0].explanation.join(' ')).toMatch(/capability/i);
  });

  it('but a low-severity call goes to the closest vehicle', () => {
    const need = { severity: 'LOW' as const, requiredCapabilities: [], preferredCapabilities: ['ADVANCED_LIFE_SUPPORT'] };
    expect(engine.rank(need, [A, B], DEFAULT_WEIGHTS).ranked[0].candidate.id).toBe('B');
  });

  it('rejects vehicles missing required capabilities, unavailable ones and unroutable ones', () => {
    const need = { severity: 'HIGH' as const, requiredCapabilities: ['ADVANCED_LIFE_SUPPORT'], preferredCapabilities: [] };
    const busy = cand('C', 0.5, 1, ['ADVANCED_LIFE_SUPPORT'], { status: 'EN_ROUTE' });
    const noRoute = cand('D', 0.6, 1, ['ADVANCED_LIFE_SUPPORT'], { route: null });
    const res = engine.rank(need, [A, B, busy, noRoute], DEFAULT_WEIGHTS);
    expect(res.ranked.map((r) => r.candidate.id)).toEqual(['A']);
    expect(res.rejected.map((r) => r.candidate.id).sort()).toEqual(['B', 'C', 'D']);
  });

  it('respects configured weights', () => {
    const need = { severity: 'MEDIUM' as const, requiredCapabilities: [], preferredCapabilities: ['ADVANCED_LIFE_SUPPORT'] };
    const capHeavy = { distance: 0.05, eta: 0.05, capability: 0.8, traffic: 0.05, workload: 0.05 };
    expect(engine.rank(need, [A, B], capHeavy).ranked[0].candidate.id).toBe('A');
  });

  it('penalises workload and traffic', () => {
    const need = { severity: 'MEDIUM' as const, requiredCapabilities: [], preferredCapabilities: [] };
    const tired = cand('T', 1, 3, [], { workloadCount: 3 });
    const fresh = cand('F', 1, 3, [], { workloadCount: 0 });
    expect(engine.rank(need, [tired, fresh], DEFAULT_WEIGHTS).ranked[0].candidate.id).toBe('F');
  });

  it('returns an empty ranking when nothing is suitable', () => {
    const need = { severity: 'HIGH' as const, requiredCapabilities: ['X'], preferredCapabilities: [] };
    expect(engine.rank(need, [A], DEFAULT_WEIGHTS).ranked).toEqual([]);
  });
});

describe('vehicle state machine', () => {
  it('accepts the main loop', () => {
    const loop = ['AVAILABLE', 'DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'RETURNING', 'AVAILABLE'] as const;
    for (let i = 0; i < loop.length - 1; i++) expect(canTransition(loop[i], loop[i + 1])).toBe(true);
  });
  it('rejects AVAILABLE -> ARRIVED', () => {
    expect(() => assertTransition('AVAILABLE', 'ARRIVED')).toThrow(InvalidTransitionError);
    expect(canTransition('ARRIVED', 'EN_ROUTE')).toBe(false);
    expect(canTransition('MAINTENANCE', 'DISPATCHED')).toBe(false);
  });
});

describe('requirements', () => {
  it('cardiac arrest is critical and needs an ALS ambulance', () => {
    expect(suggestSeverity('CARDIAC', 1)).toBe('CRITICAL');
    const n = deriveNeed('CARDIAC', 'CRITICAL', 1);
    expect(n.requiredService).toBe('AMBULANCE');
    expect(n.requiredCapabilities).toEqual(['ADVANCED_LIFE_SUPPORT']);
  });
  it('a large building fire needs fire trucks, an ambulance and a rescue vehicle', () => {
    const n = deriveNeed('FIRE', 'CRITICAL', 4);
    expect(n.requirements.map((r) => `${r.count}x${r.service}`)).toEqual(['2xFIRE_TRUCK', '1xAMBULANCE', '1xRESCUE']);
  });
  it('injury accident is high priority, minor injury is medium', () => {
    expect(suggestSeverity('ACCIDENT', 2)).toBe('HIGH');
    expect(suggestSeverity('MEDICAL', 1)).toBe('MEDIUM');
  });
});

describe('ETA service', () => {
  it('adds an intersection delay to the traffic-adjusted driving time', () => {
    const e = new RuleBasedEtaService().estimate({ travelMinutes: 6, segmentIds: ['a', 'b', 'c', 'd', 'e', 'f'] });
    expect(e.etaMinutes).toBeCloseTo(6.5, 5);
  });
});
