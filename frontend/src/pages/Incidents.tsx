import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, DataTable, Panel, PriorityBadge, Select, StatusBadge } from '../components/ui';
import IncidentForm, { CreatedIncident } from '../features/incidents/IncidentForm';
import RecommendationPanel from '../features/dispatch/RecommendationPanel';
import { get } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Incident } from '../types';
import { INCIDENT_STATUSES, INCIDENT_TYPES, PRIORITIES, dateTime, humanize } from '../utils/format';

export default function Incidents() {
  const nav = useNavigate();
  const canCreate = ['ADMIN', 'DISPATCHER'].includes(useAuthStore((s) => s.user!.role));
  const [filters, setFilters] = useState({ status: '', type: '', severity: '', active: 'true' });
  const [showForm, setShowForm] = useState(false);
  const [created, setCreated] = useState<CreatedIncident | null>(null);
  const q = useQuery({ queryKey: ['incidents', filters], queryFn: () => get<Incident[]>('/incidents', Object.fromEntries(Object.entries(filters).filter(([, v]) => v))) });
  const set = (k: string, v: string) => setFilters({ ...filters, [k]: v });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Incidents</h1>
        <Select className="w-36" aria-label="Show" value={filters.active} onChange={(e) => set('active', e.target.value)}><option value="true">Active</option><option value="false">Closed</option><option value="">All</option></Select>
        <Select className="w-36" aria-label="Type" value={filters.type} onChange={(e) => set('type', e.target.value)}><option value="">All types</option>{INCIDENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
        <Select className="w-36" aria-label="Priority" value={filters.severity} onChange={(e) => set('severity', e.target.value)}><option value="">All priorities</option>{PRIORITIES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
        <Select className="w-36" aria-label="Status" value={filters.status} onChange={(e) => set('status', e.target.value)}><option value="">Any status</option>{INCIDENT_STATUSES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
        {canCreate && <Button variant="primary" onClick={() => { setShowForm(!showForm); setCreated(null); }}><Plus className="h-4 w-4" aria-hidden />New incident</Button>}
      </div>

      {showForm && !created && <Panel title="New incident"><IncidentForm onCreated={setCreated} /></Panel>}
      {created && (
        <Panel title={`${created.incident.code} created`} actions={<Link className="text-sm text-brand underline" to={`/incidents/${created.incident.id}`}>Open incident</Link>}>
          <p className="mb-3 text-sm text-mute">Priority set to {humanize(created.incident.severity)}{created.incident.severity !== created.incident.originalSeverity && ` (system suggested ${humanize(created.incident.originalSeverity)})`}. Review the recommended vehicles and confirm.</p>
          <RecommendationPanel rec={created.recommendation} onConfirmed={() => { setCreated(null); setShowForm(false); }} />
        </Panel>
      )}

      <Panel bodyClass="p-0">
        <DataTable rowKey={(i) => i.id} rows={q.data ?? []} onRowClick={(i) => nav(`/incidents/${i.id}`)}
          empty={<div className="p-6 text-center text-sm text-mute">{q.isLoading ? 'Loading…' : 'No incidents match these filters.'}</div>}
          columns={[
            { header: 'ID', cell: (i) => <span className="num font-semibold">{i.code}</span> },
            { header: 'Type', cell: (i) => humanize(i.type) },
            { header: 'Priority', cell: (i) => <PriorityBadge value={i.severity} /> },
            { header: 'Status', cell: (i) => <StatusBadge value={i.status} /> },
            { header: 'Location', cell: (i) => i.address, className: 'max-w-56 truncate' },
            { header: 'Vehicles', cell: (i) => i.dispatches.filter((d) => d.status !== 'CANCELLED').map((d) => d.vehicleCode).join(', ') || '—' },
            { header: 'Reported', cell: (i) => dateTime(i.createdAt) },
          ]} />
      </Panel>
    </div>
  );
}
