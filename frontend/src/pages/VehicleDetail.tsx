import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { DataTable, ErrorNote, Panel, PriorityBadge, Spinner, StatusBadge, Tag } from '../components/ui';
import LiveMap from '../maps/LiveMap';
import { errorMessage, get } from '../services/api';
import type { Priority, Vehicle } from '../types';
import { dateTime, humanize, timeAgo } from '../utils/format';

type Detail = Vehicle & { history: unknown[]; recentDispatches: { id: string; status: string; dispatchedAt: string; incidentId: string; incident: { number: number; type: string; severity: Priority } }[] };

export default function VehicleDetail() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['vehicle', id], queryFn: () => get<Detail>(`/vehicles/${id}`), refetchInterval: 15000 });
  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorNote message={errorMessage(q.error)} />;
  const v = q.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><h1 className="num text-2xl font-semibold">{v.code}</h1><span className="text-lg">{v.name}</span><StatusBadge value={v.status} /></div>
      <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-mute">Type</dt><dd>{humanize(v.type)}</dd></div>
              <div><dt className="text-xs text-mute">Model</dt><dd>{v.model}</dd></div>
              <div><dt className="text-xs text-mute">Registration</dt><dd>{v.registration}</dd></div>
              <div><dt className="text-xs text-mute">Station</dt><dd>{v.stationName}</dd></div>
              <div><dt className="text-xs text-mute">Driver</dt><dd>{v.driver?.name ?? 'Unassigned'}</dd></div>
              <div><dt className="text-xs text-mute">Fuel / battery</dt><dd>{v.fuelLevel}%</dd></div>
              <div><dt className="text-xs text-mute">Speed</dt><dd>{Math.round(v.speed)} km/h</dd></div>
              <div><dt className="text-xs text-mute">Current incident</dt><dd>{v.currentIncident ? <Link className="text-brand underline" to={`/incidents/${v.currentIncident.id}`}>{v.currentIncident.code}</Link> : '—'}</dd></div>
              <div><dt className="text-xs text-mute">Last location update</dt><dd>{v.lastLocationAt ? timeAgo(v.lastLocationAt) : '—'}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-1">{v.capabilities.map((c) => <Tag key={c}>{humanize(c)}</Tag>)}</div>
          </Panel>
          <Panel title="Recent dispatches" bodyClass="p-0">
            <DataTable rowKey={(d) => d.id} rows={v.recentDispatches}
              columns={[
                { header: 'Incident', cell: (d) => <Link className="num font-semibold text-brand" to={`/incidents/${d.incidentId}`}>INC-{1000 + d.incident.number}</Link> },
                { header: 'Type', cell: (d) => humanize(d.incident.type) },
                { header: 'Priority', cell: (d) => <PriorityBadge value={d.incident.severity} /> },
                { header: 'Status', cell: (d) => <StatusBadge value={d.status} /> },
                { header: 'Dispatched', cell: (d) => dateTime(d.dispatchedAt) },
              ]} />
          </Panel>
        </div>
        <div className="h-96"><LiveMap focus={{ lat: v.lat, lon: v.lon }} zoom={14} /></div>
      </div>
    </div>
  );
}
