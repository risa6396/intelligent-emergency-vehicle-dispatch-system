import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Empty, Panel, PriorityBadge, Stat, StatusBadge } from '../components/ui';
import LiveMap, { useMapData } from '../maps/LiveMap';
import { get } from '../services/api';
import type { AnalyticsOverview, Dispatch } from '../types';
import { VEHICLE_STATUSES, humanize, minutes, timeAgo, vehicleStatusHex } from '../utils/format';

export default function Dashboard() {
  const nav = useNavigate();
  const { vehicles, incidents } = useMapData();
  const overview = useQuery({ queryKey: ['analytics', 'overview'], queryFn: () => get<AnalyticsOverview>('/analytics/overview') });
  const recent = useQuery({ queryKey: ['dispatch', 'recent'], queryFn: () => get<Dispatch[]>('/dispatch') });
  const live = overview.data?.live;
  const counts = Object.fromEntries(VEHICLE_STATUSES.map((s) => [s, vehicles.filter((v) => v.status === s).length]));
  const critical = incidents.filter((i) => i.severity === 'CRITICAL');
  const sorted = [...incidents].sort((a, b) => ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'ROUTINE'].indexOf(a.severity) - ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'ROUTINE'].indexOf(b.severity));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Active incidents" value={live?.activeIncidents ?? '–'} />
        <Stat label="Critical incidents" value={live?.criticalIncidents ?? '–'} tone={live?.criticalIncidents ? 'crit' : undefined} />
        <Stat label="Available vehicles" value={live?.availableVehicles ?? '–'} hint={`of ${live?.totalVehicles ?? '–'}`} tone="ok" />
        <Stat label="Vehicles en route" value={live?.enRouteVehicles ?? '–'} tone="brand" />
        <Stat label="Avg response time" value={overview.data ? `${overview.data.metrics.avgResponseMinutes} min` : '–'} hint="last 7 days" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
        <div className="h-[28rem] xl:h-[34rem]"><LiveMap /></div>
        <Panel title={`Active incidents (${incidents.length})`} bodyClass="p-0" className="max-h-[34rem] overflow-hidden">
          <div className="max-h-[30rem] divide-y divide-line overflow-y-auto">
            {sorted.length === 0 && <Empty title="No active incidents" hint="New incidents appear here instantly." />}
            {sorted.map((i) => (
              <button key={i.id} onClick={() => nav(`/incidents/${i.id}`)} className="block w-full px-4 py-3 text-left hover:bg-panel2">
                <div className="flex items-center justify-between gap-2"><span className="num font-semibold">{i.code}</span><PriorityBadge value={i.severity} /></div>
                <div className="text-sm">{humanize(i.type)} · {i.address}</div>
                <div className="mt-0.5 flex items-center justify-between text-xs text-mute"><StatusBadge value={i.status} /><span>{timeAgo(i.createdAt)}</span></div>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Recent dispatches" bodyClass="p-0">
          {(recent.data ?? []).slice(0, 6).map((d) => (
            <Link key={d.id} to={`/incidents/${d.incidentId}`} className="flex items-center justify-between gap-2 border-b border-line/60 px-4 py-2 text-sm last:border-0 hover:bg-panel2">
              <span><span className="num font-semibold">{d.vehicleCode}</span> → {d.incidentCode}</span>
              <span className="flex items-center gap-2 text-xs text-mute">{['DISPATCHED', 'EN_ROUTE'].includes(d.status) && `ETA ${minutes(d.etaMinutes)}`}<StatusBadge value={d.status} /></span>
            </Link>
          ))}
          {!recent.data?.length && <Empty title="No dispatches yet" />}
        </Panel>
        <Panel title="Vehicle status">
          <ul className="space-y-1.5">
            {VEHICLE_STATUSES.map((s) => (
              <li key={s} className="flex items-center gap-2 text-sm">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: vehicleStatusHex(s) }} aria-hidden /><span className="flex-1">{humanize(s)}</span>
                <span className="num font-semibold">{counts[s]}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Critical alerts" bodyClass="p-0">
          {critical.length === 0 && <Empty title="No critical incidents" />}
          {critical.map((i) => (
            <Link key={i.id} to={`/incidents/${i.id}`} className="block border-b border-line/60 px-4 py-2 text-sm last:border-0 hover:bg-panel2">
              <div className="font-semibold text-crit">{i.code} · {humanize(i.type)}</div>
              <div className="text-xs text-mute">{i.address} · {i.dispatches.length ? `${i.dispatches.length} vehicle(s) assigned` : 'No vehicle assigned'}</div>
            </Link>
          ))}
        </Panel>
      </div>
    </div>
  );
}
