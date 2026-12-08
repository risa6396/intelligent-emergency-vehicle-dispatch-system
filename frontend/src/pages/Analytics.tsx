import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Field, Input, Panel, Select, Spinner, Stat, ErrorNote } from '../components/ui';
import { errorMessage, get } from '../services/api';
import type { AnalyticsOverview, Station } from '../types';
import { INCIDENT_TYPES, PRIORITIES, VEHICLE_TYPES, humanize, priorityHex } from '../utils/format';

const AXIS = { stroke: 'rgb(138 152 165)', fontSize: 11 };
const TIP = { contentStyle: { background: 'rgb(21 28 35)', border: '1px solid rgb(38 49 59)', borderRadius: 6, color: '#E6EBEF', fontSize: 12 } };
const BRAND = '#3CC4D6';

function Chart({ title, children, empty }: { title: string; children: React.ReactElement; empty?: boolean }) {
  return <Panel title={title}><div className="h-60">{empty ? <p className="grid h-full place-items-center text-sm text-mute">No data for these filters.</p> : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}</div></Panel>;
}

export default function Analytics() {
  const [f, setF] = useState({ from: '', to: '', type: '', severity: '', vehicleType: '', stationId: '' });
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const q = useQuery({ queryKey: ['analytics', 'full', params], queryFn: () => get<AnalyticsOverview>('/analytics/overview', params) });
  const stations = useQuery({ queryKey: ['stations'], queryFn: () => get<Station[]>('/stations') });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const m = q.data?.metrics;
  const c = q.data?.charts;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Analytics</h1>
      <Panel>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="From"><Input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></Field>
          <Field label="Incident type"><Select value={f.type} onChange={(e) => set('type', e.target.value)}><option value="">All</option>{INCIDENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          <Field label="Priority"><Select value={f.severity} onChange={(e) => set('severity', e.target.value)}><option value="">All</option>{PRIORITIES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          <Field label="Vehicle type"><Select value={f.vehicleType} onChange={(e) => set('vehicleType', e.target.value)}><option value="">All</option>{VEHICLE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          <Field label="Station"><Select value={f.stationId} onChange={(e) => set('stationId', e.target.value)}><option value="">All</option>{stations.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        </div>
        <p className="mt-2 text-xs text-mute">Defaults to the last 7 days.</p>
      </Panel>
      {q.isLoading && <Spinner />}
      {q.isError && <ErrorNote message={errorMessage(q.error)} />}
      {m && c && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Average response" value={`${m.avgResponseMinutes} min`} />
            <Stat label="Median response" value={`${m.medianResponseMinutes} min`} />
            <Stat label="Fastest" value={`${m.fastestResponseMinutes} min`} tone="ok" />
            <Stat label="Slowest" value={`${m.slowestResponseMinutes} min`} tone="crit" />
            <Stat label="Average dispatch time" value={`${m.avgDispatchMinutes} min`} />
            <Stat label="Vehicle utilization" value={`${m.vehicleUtilizationPct}%`} />
            <Stat label="Incidents per day" value={m.incidentsPerDay} />
            <Stat label="Total incidents" value={m.totalIncidents} />
            <Stat label="Critical incidents" value={m.criticalIncidentCount} tone="crit" />
            <Stat label="Dispatch success rate" value={`${m.dispatchSuccessRatePct}%`} tone="ok" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Chart title="Incidents by type" empty={!c.incidentsByType.length}><BarChart data={c.incidentsByType.map((d) => ({ ...d, name: humanize(d.name) }))}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="name" {...AXIS} /><YAxis allowDecimals={false} {...AXIS} /><Tooltip {...TIP} /><Bar dataKey="value" name="Incidents" fill={BRAND} radius={[3, 3, 0, 0]} /></BarChart></Chart>
            <Chart title="Incidents by priority" empty={!c.incidentsBySeverity.some((d) => d.value)}><BarChart data={c.incidentsBySeverity.map((d) => ({ ...d, label: humanize(d.name) }))}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="label" {...AXIS} /><YAxis allowDecimals={false} {...AXIS} /><Tooltip {...TIP} /><Bar dataKey="value" name="Incidents" radius={[3, 3, 0, 0]}>{c.incidentsBySeverity.map((d) => <Cell key={d.name} fill={priorityHex[d.name as keyof typeof priorityHex]} />)}</Bar></BarChart></Chart>
            <Chart title="Incidents per hour of day" empty={!c.incidentsPerHour.some((d) => d.incidents)}><BarChart data={c.incidentsPerHour}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="hour" interval={3} {...AXIS} /><YAxis allowDecimals={false} {...AXIS} /><Tooltip {...TIP} /><Bar dataKey="incidents" fill={BRAND} radius={[2, 2, 0, 0]} /></BarChart></Chart>
            <Chart title="Response time trend (minutes)" empty={!c.responseTrend.length}><LineChart data={c.responseTrend}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="day" {...AXIS} /><YAxis {...AXIS} /><Tooltip {...TIP} /><Line type="monotone" dataKey="avgResponse" name="Average response" stroke={BRAND} strokeWidth={2} dot /></LineChart></Chart>
            <Chart title="Vehicle utilization (%)" empty={!c.vehicleUtilization.length}><BarChart data={c.vehicleUtilization} layout="vertical"><CartesianGrid stroke="rgb(38 49 59)" horizontal={false} /><XAxis type="number" domain={[0, 100]} {...AXIS} /><YAxis type="category" dataKey="vehicle" width={50} {...AXIS} /><Tooltip {...TIP} /><Bar dataKey="utilizationPct" name="Utilization %" fill="#34B27B" radius={[0, 3, 3, 0]} /></BarChart></Chart>
            <Chart title="Dispatch performance by vehicle type" empty={!c.dispatchPerformance.length}><BarChart data={c.dispatchPerformance.map((d) => ({ ...d, type: humanize(d.type) }))}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="type" {...AXIS} /><YAxis {...AXIS} /><Tooltip {...TIP} /><Legend /><Bar dataKey="avgTravelMinutes" name="Avg travel (min)" fill={BRAND} radius={[3, 3, 0, 0]} /><Bar dataKey="dispatches" name="Dispatches" fill="#E3B341" radius={[3, 3, 0, 0]} /></BarChart></Chart>
            <Chart title="Incidents by station" empty={!c.incidentsByStation.length}><BarChart data={c.incidentsByStation}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="name" {...AXIS} /><YAxis allowDecimals={false} {...AXIS} /><Tooltip {...TIP} /><Bar dataKey="value" name="Incidents served" fill="#4C9BE8" radius={[3, 3, 0, 0]} /></BarChart></Chart>
            <Chart title="Incidents per day" empty={!c.incidentsPerDay.length}><BarChart data={c.incidentsPerDay}><CartesianGrid stroke="rgb(38 49 59)" vertical={false} /><XAxis dataKey="day" {...AXIS} /><YAxis allowDecimals={false} {...AXIS} /><Tooltip {...TIP} /><Bar dataKey="incidents" fill={BRAND} radius={[3, 3, 0, 0]} /></BarChart></Chart>
          </div>
        </>
      )}
    </div>
  );
}
