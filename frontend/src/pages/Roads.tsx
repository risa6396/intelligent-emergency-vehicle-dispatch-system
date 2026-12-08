import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, DataTable, ErrorNote, Field, Input, Panel, Select, StatusBadge } from '../components/ui';
import LiveMap from '../maps/LiveMap';
import { errorMessage, get, patch, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { RoadNode, RoadSegment, TrafficLevel } from '../types';
import { humanize } from '../utils/format';

const LEVELS: TrafficLevel[] = ['LOW', 'MODERATE', 'HIGH', 'SEVERE'];

export default function Roads() {
  const qc = useQueryClient();
  const isAdmin = useAuthStore((s) => s.user!.role) === 'ADMIN';
  const q = useQuery({ queryKey: ['roads'], queryFn: () => get<{ nodes: RoadNode[]; segments: RoadSegment[] }>('/roads') });
  const [filter, setFilter] = useState('');
  const [msg, setMsg] = useState('');
  const done = () => qc.invalidateQueries({ queryKey: ['roads'] });
  const status = useMutation({
    mutationFn: ({ id, s }: { id: string; s: 'OPEN' | 'BLOCKED' }) => patch<{ rerouted: { success: boolean; changed: boolean }[] }>(`/roads/${id}/status`, { status: s }),
    onSuccess: (r) => { done(); setMsg(r.rerouted.length ? `${r.rerouted.length} active route(s) recalculated with A*.` : ''); },
  });
  const traffic = useMutation({ mutationFn: ({ id, level }: { id: string; level: TrafficLevel }) => patch(`/roads/${id}/traffic`, { level }), onSuccess: done });
  const node = useMutation({ mutationFn: (b: object) => post('/roads/nodes', b), onSuccess: done });
  const seg = useMutation({ mutationFn: (b: object) => post('/roads', b), onSuccess: done });
  const [n, setN] = useState({ name: '', lat: '', lon: '' });
  const [s, setS] = useState({ name: '', sourceId: '', destId: '', speedLimitKmh: '40' });
  const rows = (q.data?.segments ?? []).filter((x) => x.name.toLowerCase().includes(filter.toLowerCase()));
  const err = status.error ?? traffic.error ?? node.error ?? seg.error;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Roads & traffic</h1>
      <div className="h-80"><LiveMap /></div>
      {msg && <p role="status" className="rounded-md border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-brand">{msg}</p>}
      {err && <ErrorNote message={errorMessage(err)} />}
      <Panel title={`Road segments (${q.data?.segments.length ?? 0})`} actions={<Input className="w-56" placeholder="Search roads" aria-label="Search roads" value={filter} onChange={(e) => setFilter(e.target.value)} />} bodyClass="p-0">
        <DataTable rowKey={(r) => r.id} rows={rows} columns={[
          { header: 'Road', cell: (r) => r.name },
          { header: 'Length', cell: (r) => <span className="num">{r.distanceKm.toFixed(2)} km</span> },
          { header: 'Limit', cell: (r) => <span className="num">{r.speedLimitKmh} km/h</span> },
          { header: 'Traffic', cell: (r) => isAdmin ? <Select className="w-32" aria-label={`Traffic on ${r.name}`} value={r.trafficLevel} onChange={(e) => traffic.mutate({ id: r.id, level: e.target.value as TrafficLevel })}>{LEVELS.map((l) => <option key={l} value={l}>{humanize(l)} ×{{ LOW: 1, MODERATE: 1.2, HIGH: 1.5, SEVERE: 2 }[l]}</option>)}</Select> : `${humanize(r.trafficLevel)} ×${r.trafficFactor}` },
          { header: 'Status', cell: (r) => <StatusBadge value={r.status} /> },
          { header: '', cell: (r) => isAdmin && (r.status === 'OPEN' ? <Button variant="danger" onClick={() => status.mutate({ id: r.id, s: 'BLOCKED' })}>Block</Button> : <Button onClick={() => status.mutate({ id: r.id, s: 'OPEN' })}>Reopen</Button>) },
        ]} />
      </Panel>
      {isAdmin && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Add road node">
            <form className="grid grid-cols-3 items-end gap-2" onSubmit={(e) => { e.preventDefault(); node.mutate({ name: n.name, lat: +n.lat, lon: +n.lon }); setN({ name: '', lat: '', lon: '' }); }}>
              <Field label="Name" className="col-span-3"><Input required value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></Field>
              <Field label="Latitude"><Input required type="number" step="any" value={n.lat} onChange={(e) => setN({ ...n, lat: e.target.value })} /></Field>
              <Field label="Longitude"><Input required type="number" step="any" value={n.lon} onChange={(e) => setN({ ...n, lon: e.target.value })} /></Field>
              <Button type="submit" variant="primary">Add node</Button>
            </form>
          </Panel>
          <Panel title="Add road segment">
            <form className="grid grid-cols-2 items-end gap-2" onSubmit={(e) => { e.preventDefault(); seg.mutate({ ...s, speedLimitKmh: +s.speedLimitKmh }); }}>
              <Field label="Name" className="col-span-2"><Input required value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></Field>
              <Field label="From"><Select required value={s.sourceId} onChange={(e) => setS({ ...s, sourceId: e.target.value })}><option value="">Node…</option>{q.data?.nodes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
              <Field label="To"><Select required value={s.destId} onChange={(e) => setS({ ...s, destId: e.target.value })}><option value="">Node…</option>{q.data?.nodes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
              <Field label="Speed limit (km/h)"><Input required type="number" min={5} value={s.speedLimitKmh} onChange={(e) => setS({ ...s, speedLimitKmh: e.target.value })} /></Field>
              <Button type="submit" variant="primary">Add segment</Button>
            </form>
          </Panel>
        </div>
      )}
    </div>
  );
}
