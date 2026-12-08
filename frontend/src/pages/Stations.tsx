import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, DataTable, ErrorNote, Field, Input, Modal, Panel } from '../components/ui';
import MapPicker from '../maps/MapPicker';
import { del, errorMessage, get, patch, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { LatLng, Station } from '../types';

function StationForm({ station, onDone }: { station?: Station; onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(station?.name ?? '');
  const [address, setAddress] = useState(station?.address ?? '');
  const [loc, setLoc] = useState<LatLng | null>(station ? { lat: station.lat, lon: station.lon } : null);
  const save = useMutation({
    mutationFn: () => { const b = { name, address, lat: loc!.lat, lon: loc!.lon }; return station ? patch(`/stations/${station.id}`, b) : post('/stations', b); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['stations'] }); onDone(); },
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (loc) save.mutate(); }} className="space-y-3">
      <Field label="Name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Address"><Input required value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
      <Field label="Location" hint={loc ? `${loc.lat}, ${loc.lon}` : 'Click the map to place the station.'}><MapPicker value={loc} onChange={setLoc} height={220} /></Field>
      {save.isError && <ErrorNote message={errorMessage(save.error)} />}
      <div className="flex justify-end gap-2"><Button type="button" onClick={onDone}>Cancel</Button><Button type="submit" variant="primary" busy={save.isPending} disabled={!loc}>Save station</Button></div>
    </form>
  );
}

export default function Stations() {
  const qc = useQueryClient();
  const isAdmin = useAuthStore((s) => s.user!.role) === 'ADMIN';
  const q = useQuery({ queryKey: ['stations'], queryFn: () => get<Station[]>('/stations') });
  const [editing, setEditing] = useState<Station | 'new' | null>(null);
  const remove = useMutation({ mutationFn: (id: string) => del(`/stations/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['stations'] }) });
  return (
    <div className="space-y-4">
      <div className="flex items-center"><h1 className="mr-auto text-xl font-semibold">Stations</h1>{isAdmin && <Button variant="primary" onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />Add station</Button>}</div>
      {remove.isError && <ErrorNote message={errorMessage(remove.error)} />}
      <Panel bodyClass="p-0">
        <DataTable rowKey={(s) => s.id} rows={q.data ?? []} columns={[
          { header: 'Name', cell: (s) => <span className="font-semibold">{s.name}</span> },
          { header: 'Address', cell: (s) => s.address },
          { header: 'Vehicles', cell: (s) => <span className="num">{s._count?.vehicles ?? 0}</span> },
          { header: 'Coordinates', cell: (s) => <span className="num text-xs text-mute">{s.lat.toFixed(4)}, {s.lon.toFixed(4)}</span> },
          { header: '', cell: (s) => isAdmin && <span className="flex gap-1"><Button variant="quiet" onClick={() => setEditing(s)}>Edit</Button><Button variant="danger" onClick={() => window.confirm(`Remove ${s.name}?`) && remove.mutate(s.id)}>Remove</Button></span> },
        ]} />
      </Panel>
      {editing && <Modal title={editing === 'new' ? 'Add station' : `Edit ${editing.name}`} onClose={() => setEditing(null)}><StationForm station={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /></Modal>}
    </div>
  );
}
