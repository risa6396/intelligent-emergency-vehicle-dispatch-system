import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Circle, Loader2, X } from 'lucide-react';
import { Button, ErrorNote, cx } from '../../components/ui';
import { errorMessage, post } from '../../services/api';
import { useLiveStore } from '../../store/liveStore';

export default function DemoPanel() {
  const { demoSteps, setDemoOpen, clearDemo } = useLiveStore();
  const start = useMutation({ mutationFn: () => post('/demo/start'), onMutate: () => useLiveStore.setState({ demoSteps: [] }) });
  const stop = useMutation({ mutationFn: () => post('/demo/stop') });
  const last = demoSteps[demoSteps.length - 1];
  const finished = last && (last.step === last.total || last.step === -1);
  const running = !!last && !finished;
  const total = last?.total ?? 19;

  return (
    <aside className="fixed bottom-4 left-4 top-16 z-[2500] flex w-96 max-w-[calc(100vw-2rem)] flex-col rounded-lg border border-line bg-panel shadow-2xl md:left-56" aria-label="End-to-end demo">
      <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <div><h2 className="font-semibold">End-to-end demo</h2><p className="text-xs text-mute">A critical cardiac call, from report to resolution</p></div>
        <button onClick={() => setDemoOpen(false)} aria-label="Hide demo panel" className="rounded p-1 hover:bg-panel2"><X className="h-4 w-4" /></button>
      </header>
      <div className="flex gap-2 border-b border-line p-3">
        <Button variant="primary" busy={start.isPending} disabled={running} onClick={() => start.mutate()}>{demoSteps.length ? 'Run again' : 'Start demo'}</Button>
        <Button variant="danger" disabled={!running} onClick={() => stop.mutate()}>Stop</Button>
        {demoSteps.length > 0 && !running && <Button variant="quiet" onClick={clearDemo}>Clear</Button>}
      </div>
      {(start.isError || stop.isError) && <div className="p-3"><ErrorNote message={errorMessage(start.error ?? stop.error)} /></div>}
      <ol className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {demoSteps.length === 0 && <li className="text-sm text-mute">Press Start demo. Watch the live map: the incident appears, a vehicle is chosen, drives, gets rerouted around a closed road, arrives and the analytics update.</li>}
        {demoSteps.map((s, i) => {
          const isLast = i === demoSteps.length - 1;
          const failed = s.step === -1;
          return (
            <li key={`${s.step}-${i}`} className="flex gap-3">
              {failed ? <Circle className="mt-0.5 h-4 w-4 shrink-0 text-crit" aria-hidden /> : isLast && running ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-brand" aria-hidden /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden />}
              <div className="min-w-0">
                <div className={cx('text-sm font-semibold', failed && 'text-crit')}>{failed ? s.title : `${s.step}. ${s.title}`}</div>
                <div className="text-xs text-mute">{s.detail}</div>
                {Array.isArray((s.data as { explanation?: string[] } | undefined)?.explanation) && (
                  <ul className="mt-1 list-disc pl-4 text-xs text-mute">{(s.data as { explanation: string[] }).explanation.map((l) => <li key={l}>{l}</li>)}</ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <footer className="border-t border-line px-4 py-2 text-xs text-mute">Step {Math.max(0, last?.step ?? 0)} of {total}</footer>
    </aside>
  );
}
