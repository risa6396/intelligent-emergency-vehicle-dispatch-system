import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlayCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, ErrorNote, Field, Input, Panel, Spinner } from '../components/ui';
import SimulationControls from '../features/settings/SimulationControls';
import { errorMessage, get, put } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useLiveStore } from '../store/liveStore';
import type { DispatchConfig } from '../types';

const WEIGHTS = [
  ['distanceWeight', 'Distance', 'Road distance to the incident'], ['etaWeight', 'ETA', 'Estimated arrival time including traffic'],
  ['capabilityWeight', 'Capability', 'Fit with preferred capabilities (counts up to 3× for critical incidents)'],
  ['trafficWeight', 'Traffic', 'Congestion on the route'], ['workloadWeight', 'Workload', 'Recent assignments of the vehicle'],
] as const;

export default function Settings() {
  const qc = useQueryClient();
  const isAdmin = useAuthStore((s) => s.user!.role) === 'ADMIN';
  const q = useQuery({ queryKey: ['config'], queryFn: () => get<DispatchConfig>('/config') });
  const [cfg, setCfg] = useState<DispatchConfig | null>(null);
  useEffect(() => { if (q.data) setCfg(q.data); }, [q.data]);
  const save = useMutation({ mutationFn: () => put<DispatchConfig>('/config', cfg!), onSuccess: (d) => { qc.setQueryData(['config'], d); useLiveStore.getState().toast({ tone: 'ok', title: 'Settings saved' }); } });
  if (!cfg) return <Spinner />;
  const total = WEIGHTS.reduce((s, [k]) => s + cfg[k], 0) || 1;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Settings</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dispatch scoring weights">
          <p className="mb-3 text-sm text-mute">Lower scores win. Weights are stored in the database and normalised to percentages.</p>
          <div className="space-y-3">
            {WEIGHTS.map(([k, label, hint]) => (
              <div key={k}>
                <div className="flex justify-between text-sm"><label htmlFor={k} className="font-medium">{label}</label><span className="num">{Math.round((cfg[k] / total) * 100)}%</span></div>
                <input id={k} type="range" min={0} max={1} step={0.05} disabled={!isAdmin} value={cfg[k]} onChange={(e) => setCfg({ ...cfg, [k]: +e.target.value })} className="w-full accent-[rgb(var(--brand))]" />
                <p className="text-xs text-mute">{hint}</p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Simulation & notifications">
          <div className="space-y-3">
            <Field label="Simulation speed" hint="How many times faster than real time vehicles drive."><Input type="number" min={1} max={30} disabled={!isAdmin} value={cfg.simulationSpeed} onChange={(e) => setCfg({ ...cfg, simulationSpeed: +e.target.value })} /></Field>
            <Field label="New incident every (seconds)"><Input type="number" min={5} disabled={!isAdmin} value={cfg.simulationIntervalSec} onChange={(e) => setCfg({ ...cfg, simulationIntervalSec: +e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!isAdmin} checked={cfg.autoDispatch} onChange={(e) => setCfg({ ...cfg, autoDispatch: e.target.checked })} />Simulation dispatches the recommended vehicle automatically</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!isAdmin} checked={cfg.notificationsEnabled} onChange={(e) => setCfg({ ...cfg, notificationsEnabled: e.target.checked })} />Create notifications</label>
          </div>
        </Panel>
      </div>
      {save.isError && <ErrorNote message={errorMessage(save.error)} />}
      {isAdmin && <div><Button variant="primary" busy={save.isPending} onClick={() => save.mutate()}>Save settings</Button></div>}
      <Panel title="Simulation"><SimulationControls /></Panel>
      <Panel title="Guided demo"><p className="mb-3 text-sm text-mute">Runs the full 19-step scenario with live narration: KD-Tree search, A* routing, scoring, dispatch, a road closure and rerouting, arrival and analytics.</p><Button variant="primary" onClick={() => useLiveStore.getState().setDemoOpen(true)}><PlayCircle className="h-4 w-4" aria-hidden />Open demo panel</Button></Panel>
    </div>
  );
}
