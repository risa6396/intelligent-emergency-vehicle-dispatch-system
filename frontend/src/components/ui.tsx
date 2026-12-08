import { Loader2, X } from 'lucide-react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import type { Priority } from '../types';
import { humanize, priorityTone, statusTone } from '../utils/format';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Panel({ title, actions, children, className, bodyClass }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cx('rounded-lg border border-line bg-panel', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={cx('p-4', bodyClass)}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: 'crit' | 'ok' | 'brand' }) {
  const color = tone === 'crit' ? 'text-crit' : tone === 'ok' ? 'text-ok' : tone === 'brand' ? 'text-brand' : 'text-ink';
  return (
    <div className="rounded-lg border border-line bg-panel px-4 py-3">
      <div className="text-xs text-mute">{label}</div>
      <div className={cx('num text-3xl font-semibold leading-tight', color)}>{value}</div>
      {hint && <div className="text-xs text-mute">{hint}</div>}
    </div>
  );
}

const pill = 'inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap';
export const PriorityBadge = ({ value }: { value: Priority }) => <span className={cx(pill, priorityTone[value])}>{humanize(value)}</span>;
export const StatusBadge = ({ value }: { value: string }) => <span className={cx(pill, statusTone(value))}>{humanize(value)}</span>;
export const Tag = ({ children }: { children: ReactNode }) => <span className="rounded bg-panel2 px-1.5 py-0.5 text-xs text-mute ring-1 ring-inset ring-line">{children}</span>;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'quiet'; busy?: boolean };
export function Button({ variant = 'ghost', busy, className, children, disabled, ...rest }: BtnProps) {
  const v = {
    primary: 'bg-brand text-bg hover:opacity-90 font-semibold',
    ghost: 'border border-line bg-panel2 hover:border-brand/60',
    quiet: 'hover:bg-panel2',
    danger: 'bg-crit/15 text-crit ring-1 ring-inset ring-crit/40 hover:bg-crit/25',
  }[variant];
  return (
    <button {...rest} disabled={disabled || busy} className={cx('inline-flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-50', v, className)}>
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

const field = 'w-full rounded-md border border-line bg-panel2 px-2.5 py-1.5 text-sm placeholder:text-mute/70 focus:border-brand';
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block text-sm', className)}>
      <span className="mb-1 block text-xs font-medium text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(field, p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(field, p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(field, p.className)} />;

export const Spinner = ({ label = 'Loading' }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-2 p-6 text-sm text-mute"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{label}…</div>
);
export const ErrorNote = ({ message }: { message: string }) => <div role="alert" className="rounded-md border border-crit/40 bg-crit/10 px-3 py-2 text-sm text-crit">{message}</div>;
export const Empty = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="p-6 text-center"><div className="text-sm font-medium">{title}</div>{hint && <div className="mt-1 text-xs text-mute">{hint}</div>}</div>
);

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-[2000] flex items-start justify-center overflow-y-auto bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('mt-10 w-full rounded-lg border border-line bg-panel shadow-xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 hover:bg-panel2"><X className="h-4 w-4" /></button>
        </header>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export interface Column<T> { header: string; cell: (row: T) => ReactNode; className?: string }
export function DataTable<T>({ columns, rows, onRowClick, empty, rowKey }: { columns: Column<T>[]; rows: T[]; onRowClick?: (r: T) => void; empty?: ReactNode; rowKey: (r: T) => string }) {
  if (!rows.length) return <>{empty ?? <Empty title="Nothing to show yet" />}</>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-mute">{columns.map((c) => <th key={c.header} className={cx('px-3 py-2 font-medium', c.className)}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={() => onRowClick?.(r)} className={cx('border-b border-line/60 last:border-0', onRowClick && 'cursor-pointer hover:bg-panel2')}>
              {columns.map((c) => <td key={c.header} className={cx('px-3 py-2 align-middle', c.className)}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
