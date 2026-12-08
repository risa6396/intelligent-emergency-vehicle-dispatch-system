import { X } from 'lucide-react';
import { useLiveStore } from '../store/liveStore';
import { cx } from './ui';

export default function Toasts() {
  const { toasts, dismiss } = useLiveStore();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[3000] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx('pointer-events-auto flex items-start gap-2 rounded-md border bg-panel p-3 shadow-lg', t.tone === 'crit' ? 'border-crit' : t.tone === 'warn' ? 'border-high' : t.tone === 'ok' ? 'border-ok' : 'border-line')}>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">{t.title}</div>
            {t.body && <div className="text-xs text-mute">{t.body}</div>}
          </div>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="rounded p-0.5 hover:bg-panel2"><X className="h-3.5 w-3.5" /></button>
        </div>
      ))}
    </div>
  );
}
