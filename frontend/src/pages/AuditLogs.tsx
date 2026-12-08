import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, DataTable, Field, Input, Panel, Select } from '../components/ui';
import { get } from '../services/api';
import type { AuditEntry } from '../types';
import { dateTime } from '../utils/format';

const ENTITIES = ['Incident', 'Dispatch', 'Vehicle', 'RoadSegment', 'User', 'Station', 'DispatchConfiguration'];
const short = (v: unknown) => (v == null ? '—' : JSON.stringify(v).slice(0, 90));

export default function AuditLogs() {
  const [f, setF] = useState({ search: '', entity: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const params = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, pageSize: 25 };
  const q = useQuery({ queryKey: ['audit', params], queryFn: () => get<{ items: AuditEntry[]; total: number; pages: number }>('/audit-logs', params), placeholderData: (p) => p });
  const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setPage(1); };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Audit log</h1>
      <Panel><div className="grid gap-3 sm:grid-cols-4">
        <Field label="Search"><Input placeholder="User, action or ID" value={f.search} onChange={(e) => set('search', e.target.value)} /></Field>
        <Field label="Entity"><Select value={f.entity} onChange={(e) => set('entity', e.target.value)}><option value="">All</option>{ENTITIES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="From"><Input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></Field>
      </div></Panel>
      <Panel bodyClass="p-0">
        <DataTable rowKey={(a) => a.id} rows={q.data?.items ?? []} columns={[
          { header: 'Time', cell: (a) => dateTime(a.createdAt) },
          { header: 'User', cell: (a) => a.userName ?? 'System' },
          { header: 'Action', cell: (a) => <span className="font-semibold">{a.action}</span> },
          { header: 'Entity', cell: (a) => `${a.entity} ${a.entityId.slice(0, 8)}` },
          { header: 'Before', cell: (a) => <code className="text-xs text-mute">{short(a.oldValue)}</code> },
          { header: 'After', cell: (a) => <code className="text-xs text-mute">{short(a.newValue)}</code> },
        ]} />
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-sm">
          <span className="text-mute">{q.data?.total ?? 0} entries</span>
          <span className="flex items-center gap-2"><Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="num">{page} / {q.data?.pages ?? 1}</span><Button disabled={page >= (q.data?.pages ?? 1)} onClick={() => setPage(page + 1)}>Next</Button></span>
        </div>
      </Panel>
    </div>
  );
}
