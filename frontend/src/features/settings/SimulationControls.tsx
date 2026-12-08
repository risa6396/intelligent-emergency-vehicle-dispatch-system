import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button, ErrorNote } from '../../components/ui';
import { errorMessage, get, post } from '../../services/api';
import type { SimState } from '../../types';

export default function SimulationControls() {
  const qc = useQueryClient();
  const sim = useQuery({ queryKey: ['sim'], queryFn: () => get<SimState>('/simulation/status') });
  const act = useMutation({ mutationFn: (a: 'start' | 'pause' | 'reset') => post<SimState>(`/simulation/${a}`), onSuccess: (d) => { qc.setQueryData(['sim'], d); qc.invalidateQueries(); } });
  const s = sim.data;
  return (
    <div className="space-y-3">
      <p className="text-sm text-mute">The simulation creates incidents, auto-dispatches the best vehicle, drives vehicles along their routes, and randomly changes traffic and closes roads. Reset returns every vehicle to its station and clears simulated incidents.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => act.mutate('start')} disabled={s?.running} busy={act.isPending && act.variables === 'start'}><Play className="h-4 w-4" aria-hidden />Start</Button>
        <Button onClick={() => act.mutate('pause')} disabled={!s?.running}><Pause className="h-4 w-4" aria-hidden />Pause</Button>
        <Button onClick={() => act.mutate('reset')} busy={act.isPending && act.variables === 'reset'}><RotateCcw className="h-4 w-4" aria-hidden />Reset</Button>
        <span className="text-sm text-mute">{s ? `${s.running ? 'Running' : s.paused ? 'Paused' : 'Stopped'} · ${s.incidentsGenerated} incidents generated` : ''}</span>
      </div>
      {act.isError && <ErrorNote message={errorMessage(act.error)} />}
    </div>
  );
}
