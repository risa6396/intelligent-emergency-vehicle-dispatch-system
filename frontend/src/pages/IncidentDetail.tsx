import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, DataTable, ErrorNote, Field, Input, Panel, PriorityBadge, Select, Spinner, StatusBadge, Tag } from '../components/ui';
import LiveMap from '../maps/LiveMap';
import { errorMessage, get, patch, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Incident, IncidentHistory, Priority } from '../types';
import { PRIORITIES, dateTime, humanize, km, minutes } from '../utils/format';

export default function IncidentDetail() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const staff = ['ADMIN', 'DISPATCHER'].includes(useAuthStore((s) => s.user!.role));
  const q = useQuery({ queryKey: ['incident', id], queryFn: () => get<Incident & { history: IncidentHistory[] }>(`/incidents/${id}`) });
  const [sev, setSev] = useState<Priority | ''>('');
  const [reason, setReason] = useState('');
  const upd = useMutation({ mutationFn: (b: object) => patch(`/incidents/${id}`, b), onSuccess: () => { qc.invalidateQueries(); setSev(''); setReason(''); } });
  const cancel = useMutation({ mutationFn: (dispatchId: string) => post('/dispatch/cancel', { dispatchId, reason: 'Cancelled by dispatcher' }), onSuccess: () => qc.invalidateQueries() });

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorNote message={errorMessage(q.error)} />;
  const i = q.data;
  const open = !['RESOLVED', 'CANCELLED'].includes(i.status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="num text-2xl font-semibold">{i.code}</h1><span className="text-lg">{humanize(i.type)}</span><PriorityBadge value={i.severity} /><StatusBadge value={i.status} />
        <div className="ml-auto flex gap-2">
          {staff && open && <Link to={`/dispatch?incident=${i.id}`}><Button variant="primary">Find vehicles</Button></Link>}
          {staff && open && <Button onClick={() => upd.mutate({ status: 'RESOLVED', reason: 'Resolved by dispatcher' })}>Mark resolved</Button>}
          {staff && open && <Button variant="danger" onClick={() => upd.mutate({ status: 'CANCELLED', reason: 'Cancelled by dispatcher' })}>Cancel incident</Button>}
        </div>
      </div>
      {(upd.isError || cancel.isError) && <ErrorNote message={errorMessage(upd.error ?? cancel.error)} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2"><dt className="text-xs text-mute">Description</dt><dd>{i.description}</dd></div>
              <div><dt className="text-xs text-mute">Location</dt><dd>{i.address}</dd></div>
              <div><dt className="text-xs text-mute">People affected</dt><dd>{i.peopleAffected}</dd></div>
              <div><dt className="text-xs text-mute">Reported</dt><dd>{dateTime(i.createdAt)} by {i.createdBy?.name ?? 'system'}</dd></div>
              <div><dt className="text-xs text-mute">Dispatcher</dt><dd>{i.assignedDispatcher?.name ?? '—'}</dd></div>
              <div><dt className="text-xs text-mute">Dispatched / arrived / resolved</dt><dd>{dateTime(i.dispatchedAt)} / {dateTime(i.arrivedAt)} / {dateTime(i.resolvedAt)}</dd></div>
              <div><dt className="text-xs text-mute">Needs</dt><dd className="flex flex-wrap gap-1">{i.requirements.map((r) => <Tag key={r.service}>{r.count} × {humanize(r.service)}</Tag>)}</dd></div>
            </dl>
            {staff && open && (
              <div className="mt-4 grid items-end gap-2 border-t border-line pt-3 sm:grid-cols-[10rem_1fr_auto]">
                <Field label="Change priority"><Select value={sev} onChange={(e) => setSev(e.target.value as Priority)}><option value="">Select…</option>{PRIORITIES.filter((p) => p !== i.severity).map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</Select></Field>
                <Field label="Reason (recorded)"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <Button disabled={!sev || !reason.trim()} busy={upd.isPending} onClick={() => upd.mutate({ severity: sev, reason })}>Update priority</Button>
              </div>
            )}
          </Panel>

          <Panel title="Dispatches" bodyClass="p-0">
            <DataTable rowKey={(d) => d.id} rows={i.dispatches}
              columns={[
                { header: 'Vehicle', cell: (d) => <Link className="num font-semibold text-brand" to={`/vehicles/${d.vehicleId}`}>{d.vehicleCode}</Link> },
                { header: 'Status', cell: (d) => <StatusBadge value={d.status} /> },
                { header: 'ETA', cell: (d) => (['DISPATCHED', 'EN_ROUTE'].includes(d.status) ? minutes(d.etaMinutes) : '—') },
                { header: 'Distance', cell: (d) => km(d.distanceKm) },
                { header: 'Why', cell: (d) => <span className="text-xs text-mute">{d.overridden ? `Override: ${d.overrideReason ?? ''}` : d.explanation?.slice(0, 3).join(' · ')}</span> },
                { header: '', cell: (d) => staff && ['DISPATCHED', 'EN_ROUTE', 'ARRIVED'].includes(d.status) ? <Button variant="danger" onClick={() => cancel.mutate(d.id)}>Cancel</Button> : null },
              ]} />
          </Panel>

          <Panel title="History">
            <ol className="space-y-2 text-sm">
              {i.history.map((h) => (
                <li key={h.id} className="flex gap-3"><span className="w-36 shrink-0 text-xs text-mute">{dateTime(h.createdAt)}</span><span>{humanize(h.action)}{h.userName && <span className="text-mute"> · {h.userName}</span>}{h.reason && <span className="text-mute"> · “{h.reason}”</span>}</span></li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="h-96 lg:h-[34rem]"><LiveMap focus={{ lat: i.lat, lon: i.lon }} zoom={14} /></div>
      </div>
    </div>
  );
}
