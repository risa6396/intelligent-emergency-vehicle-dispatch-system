import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, ChevronUp, Radio } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, ErrorNote, Field, Input, PriorityBadge, Tag, cx } from '../../components/ui';
import { errorMessage, post } from '../../services/api';
import type { Contributions, Dispatch, RankedVehicle, Recommendation } from '../../types';
import { humanize, km, minutes } from '../../utils/format';

const PARTS: { key: keyof Contributions; label: string; color: string }[] = [
  { key: 'distance', label: 'Distance', color: 'bg-low' }, { key: 'eta', label: 'ETA', color: 'bg-brand' },
  { key: 'capability', label: 'Capability', color: 'bg-med' }, { key: 'traffic', label: 'Traffic', color: 'bg-high' }, { key: 'workload', label: 'Workload', color: 'bg-mute' },
];

/** Lower score is better, so a shorter stacked bar means a better fit. Segments show where the score comes from. */
function ScoreBar({ v }: { v: RankedVehicle }) {
  const total = Object.values(v.contributions).reduce((a, b) => a + b, 0) || 1;
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded bg-panel2" role="img" aria-label={`Score ${v.score.toFixed(2)}: ${PARTS.map((p) => `${p.label} ${v.contributions[p.key].toFixed(2)}`).join(', ')}`}>
        {PARTS.map((p) => <div key={p.key} className={p.color} style={{ width: `${(v.contributions[p.key] / total) * 100}%` }} title={`${p.label}: ${v.contributions[p.key].toFixed(3)}`} />)}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-mute">
        {PARTS.map((p) => <span key={p.key}><span className={cx('mr-1 inline-block h-2 w-2 rounded-sm', p.color)} />{p.label} {v.contributions[p.key].toFixed(2)}</span>)}
      </div>
    </div>
  );
}

export default function RecommendationPanel({ rec, onConfirmed }: { rec: Recommendation; onConfirmed?: (d: Dispatch[]) => void }) {
  const qc = useQueryClient();
  const initial = useMemo(() => rec.requirements.map((r) => r.recommendedIds), [rec]);
  const [picked, setPicked] = useState<string[][]>(initial);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setPicked(initial), [initial]);

  const confirm = useMutation({
    mutationFn: () => post<Dispatch[]>('/dispatch/confirm', { incidentId: rec.incident.id, assignments: picked.flat().map((vehicleId) => ({ vehicleId, overrideReason: reasons[vehicleId]?.trim() || undefined })) }),
    onSuccess: (d) => { qc.invalidateQueries(); onConfirmed?.(d); },
  });

  const toggle = (slot: number, id: string, needed: number) =>
    setPicked((p) => p.map((ids, i) => (i !== slot ? ids : needed === 1 ? [id] : ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-needed))));

  const total = picked.flat().length;
  const overrides = rec.requirements.flatMap((r, i) => picked[i]?.filter((id) => !r.recommendedIds.includes(id)) ?? []);
  const missingReason = overrides.some((id) => !reasons[id]?.trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-mute">Incident</span><span className="num font-semibold">{rec.incident.code}</span>
        <span className="text-sm">{humanize(rec.incident.type)}</span><PriorityBadge value={rec.incident.severity} />
        <span className="text-sm text-mute">{rec.incident.address}</span>
      </div>

      {rec.requirements.map((slot, si) => (
        <section key={si} className="rounded-lg border border-line bg-panel">
          <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <h3 className="text-sm font-semibold">{humanize(slot.service)} × {slot.count}</h3>
            {slot.capabilities.map((c) => <Tag key={c}>{humanize(c)}</Tag>)}
            {slot.needed > 0 && <span className="ml-auto text-xs text-mute" title="KD-Tree nearest-neighbour search, then capability filter, then A* routing">
              KD-Tree: {slot.trace.kdCandidates} nearby · {slot.trace.afterCapabilityFilter} capable · {slot.trace.routesCalculated} routed
            </span>}
          </header>
          <div className="space-y-3 p-4">
            {slot.needed === 0 && <p className="text-sm text-ok">Already covered by vehicles on this incident.</p>}
            {slot.needed > 0 && slot.ranked.length === 0 && (
              <div className="space-y-2">
                <ErrorNote message={`No suitable ${humanize(slot.service).toLowerCase()} is available right now.`} />
                {slot.rejected.slice(0, 5).map((r) => <p key={r.vehicleId} className="text-xs text-mute"><strong>{r.code}</strong>: {r.reasons.join('; ')}</p>)}
              </div>
            )}
            {slot.ranked.slice(0, 6).map((v) => {
              const selected = picked[si]?.includes(v.vehicleId);
              const recommended = slot.recommendedIds.includes(v.vehicleId);
              const expanded = recommended || open === v.vehicleId;
              return (
                <div key={v.vehicleId} className={cx('rounded-md border p-3', selected ? 'border-brand bg-brand/5' : 'border-line')}>
                  <div className="flex flex-wrap items-center gap-3">
                    <input type={slot.needed === 1 ? 'radio' : 'checkbox'} name={`slot-${si}`} checked={!!selected} onChange={() => toggle(si, v.vehicleId, slot.needed)} aria-label={`Select ${v.code}`} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><span className="num text-lg font-semibold">{v.code}</span>{recommended && <span className="rounded bg-ok/15 px-1.5 py-0.5 text-xs font-semibold text-ok ring-1 ring-inset ring-ok/40">Recommended</span>}</div>
                      <div className="text-xs text-mute">{v.name} · {humanize(v.status)}</div>
                    </div>
                    <div className="num ml-auto flex gap-5 text-right">
                      <div><div className="text-lg font-semibold">{km(v.distanceKm)}</div><div className="text-[11px] text-mute">by road</div></div>
                      <div><div className="text-lg font-semibold">{minutes(v.etaMinutes)}</div><div className="text-[11px] text-mute">ETA</div></div>
                      <div><div className="text-lg font-semibold">{v.score.toFixed(2)}</div><div className="text-[11px] text-mute">score</div></div>
                    </div>
                    {!recommended && <button className="rounded p-1 hover:bg-panel2" onClick={() => setOpen(open === v.vehicleId ? null : v.vehicleId)} aria-label={expanded ? 'Hide details' : 'Show details'}>{expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>}
                  </div>
                  {expanded && (
                    <div className="mt-3 grid gap-3 border-t border-line pt-3 md:grid-cols-2">
                      <div>
                        <div className="mb-1 text-xs font-semibold text-mute">{recommended ? 'Why this vehicle?' : 'About this vehicle'}</div>
                        <ul className="space-y-0.5 text-sm">{v.explanation.map((l) => <li key={l} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden />{l}</li>)}</ul>
                      </div>
                      <div>
                        <div className="mb-1 text-xs font-semibold text-mute">Score breakdown (lower is better)</div>
                        <ScoreBar v={v} />
                        <div className="mt-2 text-[11px] text-mute">{v.algorithm.replace('_', '*')} expanded {v.nodesExpanded} nodes · straight line {km(v.straightLineKm)} · {v.traffic} traffic</div>
                      </div>
                    </div>
                  )}
                  {selected && !slot.recommendedIds.includes(v.vehicleId) && (
                    <Field label="Reason for choosing this vehicle (recorded in the audit log)" className="mt-3"><Input value={reasons[v.vehicleId] ?? ''} onChange={(e) => setReasons({ ...reasons, [v.vehicleId]: e.target.value })} placeholder="e.g. crew already at the scene entrance" /></Field>
                  )}
                </div>
              );
            })}
            {slot.rejected.length > 0 && slot.ranked.length > 0 && (
              <details className="text-xs text-mute"><summary className="cursor-pointer">{slot.rejected.length} vehicles filtered out</summary>
                <ul className="mt-1 space-y-0.5">{slot.rejected.map((r) => <li key={r.vehicleId}><strong>{r.code}</strong>: {r.reasons.join('; ')}</li>)}</ul>
              </details>
            )}
          </div>
        </section>
      ))}

      {confirm.isError && <ErrorNote message={errorMessage(confirm.error)} />}
      {!rec.fulfilled || total > 0 ? (
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-mute">{total} vehicle{total === 1 ? '' : 's'} selected</span>
          <Button variant="primary" busy={confirm.isPending} disabled={total === 0 || missingReason} onClick={() => confirm.mutate()}><Radio className="h-4 w-4" aria-hidden />Confirm dispatch</Button>
        </div>
      ) : null}
    </div>
  );
}
