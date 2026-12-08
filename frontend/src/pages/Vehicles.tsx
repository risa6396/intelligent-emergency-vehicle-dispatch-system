import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, DataTable, ErrorNote, Modal, Panel, Select, StatusBadge, Tag } from '../components/ui';
import VehicleForm from '../features/vehicles/VehicleForm';
import { del, errorMessage, get } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Vehicle } from '../types';
import { VEHICLE_STATUSES, VEHICLE_TYPES, humanize } from '../utils/format';

export default function Vehicles() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const isAdmin = useAuthStore((s) => s.user!.role) === 'ADMIN';
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: () => get<Vehicle[]>('/vehicles') });
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const remove = useMutation({ mutationFn: (id: string) => del(`/vehicles/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['vehicles'] }) });
  const rows = (vehicles.data ?? []).filter((v) => (!type || v.type === type) && (!status || v.status === status));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Vehicles</h1>
        <Select className="w-40" aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{VEHICLE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
        <Select className="w-40" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{VEHICLE_STATUSES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
        {isAdmin && <Button variant="primary" onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />Add vehicle</Button>}
      </div>
      {remove.isError && <ErrorNote message={errorMessage(remove.error)} />}
      <Panel bodyClass="p-0">
        <DataTable rowKey={(v) => v.id} rows={rows} onRowClick={(v) => nav(`/vehicles/${v.id}`)}
          columns={[
            { header: 'ID', cell: (v) => <span className="num font-semibold">{v.code}</span> },
            { header: 'Type', cell: (v) => humanize(v.type) },
            { header: 'Status', cell: (v) => <StatusBadge value={v.status} /> },
            { header: 'Station', cell: (v) => v.stationName },
            { header: 'Driver', cell: (v) => v.driver?.name ?? '—' },
            { header: 'Assignment', cell: (v) => v.currentIncident?.code ?? '—' },
            { header: 'Capabilities', cell: (v) => <span className="flex flex-wrap gap-1">{v.capabilities.slice(0, 3).map((c) => <Tag key={c}>{humanize(c)}</Tag>)}{v.capabilities.length > 3 && <Tag>+{v.capabilities.length - 3}</Tag>}</span> },
            { header: '', cell: (v) => isAdmin && (
              <span className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                <Button variant="quiet" onClick={() => setEditing(v)}>Edit</Button>
                <Button variant="danger" onClick={() => window.confirm(`Remove ${v.code}?`) && remove.mutate(v.id)}>Remove</Button>
              </span>
            ) },
          ]} />
      </Panel>
      {editing && <Modal wide title={editing === 'new' ? 'Add vehicle' : `Edit ${editing.code}`} onClose={() => setEditing(null)}><VehicleForm vehicle={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /></Modal>}
    </div>
  );
}
