import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Button, DataTable, Empty, ErrorNote, Field, Panel, PriorityBadge, Select, Spinner, StatusBadge } from '../components/ui';
import RecommendationPanel from '../features/dispatch/RecommendationPanel';
import { errorMessage, get, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Dispatch as DispatchT, Incident, Recommendation } from '../types';
import { humanize, km, minutes } from '../utils/format';

export default function DispatchPage() {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const staff = ['ADMIN', 'DISPATCHER'].includes(useAuthStore((s) => s.user!.role));
  const incidentId = params.get('incident') ?? '';
  const incidents = useQuery({ queryKey: ['incidents', 'active'], queryFn: () => get<Incident[]>('/incidents', { active: 'true' }) });
  const active = useQuery({ queryKey: ['dispatch', 'active'], queryFn: () => get<DispatchT[]>('/dispatch', { active: 'true' }) });
  const rec = useQuery({ queryKey: ['recommendation', incidentId], enabled: !!incidentId && staff, queryFn: () => post<Recommendation>('/dispatch/recommend', { incidentId }) });
  const cancel = useMutation({ mutationFn: (dispatchId: string) => post('/dispatch/cancel', { dispatchId }), onSuccess: () => qc.invalidateQueries() });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Dispatch</h1>
      {staff && (
        <Panel title="Recommend vehicles">
          <Field label="Incident" className="max-w-md">
            <Select value={incidentId} onChange={(e) => setParams(e.target.value ? { incident: e.target.value } : {})}>
              <option value="">Select an active incident…</option>
              {incidents.data?.map((i) => <option key={i.id} value={i.id}>{i.code} · {humanize(i.type)} · {humanize(i.severity)} · {i.address}</option>)}
            </Select>
          </Field>
          <div className="mt-4">
            {!incidentId && <Empty title="Choose an incident to see ranked vehicles" hint="Each recommendation explains why the vehicle was chosen." />}
            {rec.isFetching && !rec.data && <Spinner label="Searching nearby vehicles and routing" />}
            {rec.isError && <ErrorNote message={errorMessage(rec.error)} />}
            {rec.data && incidentId && <RecommendationPanel rec={rec.data} />}
          </div>
        </Panel>
      )}
      <Panel title={`Active dispatches (${active.data?.length ?? 0})`} bodyClass="p-0">
        <DataTable rowKey={(d) => d.id} rows={active.data ?? []} empty={<Empty title="No vehicles are responding" />}
          columns={[
            { header: 'Vehicle', cell: (d) => <span className="num font-semibold">{d.vehicleCode}</span> },
            { header: 'Incident', cell: (d) => <span>{d.incidentCode} {d.severity && <PriorityBadge value={d.severity} />}</span> },
            { header: 'Status', cell: (d) => <StatusBadge value={d.status} /> },
            { header: 'ETA', cell: (d) => (d.status === 'ARRIVED' ? 'On scene' : minutes(d.etaMinutes)) },
            { header: 'Distance', cell: (d) => km(d.distanceKm) },
            { header: 'Route', cell: (d) => (d.route ? `${d.route.algorithm.replace('_', '*')} v${d.route.version}` : '—') },
            { header: '', cell: (d) => staff ? <Button variant="danger" onClick={() => cancel.mutate(d.id)}>Cancel</Button> : null },
          ]} />
        {cancel.isError && <div className="p-3"><ErrorNote message={errorMessage(cancel.error)} /></div>}
      </Panel>
    </div>
  );
}
