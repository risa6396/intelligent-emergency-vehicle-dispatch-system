import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorNote, Field, Input, Select, cx } from '../../components/ui';
import { errorMessage, get, patch, post } from '../../services/api';
import type { Capability, Station, User, Vehicle, VehicleStatus, VehicleType } from '../../types';
import { VEHICLE_STATUSES, VEHICLE_TYPES, humanize } from '../../utils/format';

export default function VehicleForm({ vehicle, onDone }: { vehicle?: Vehicle; onDone: () => void }) {
  const qc = useQueryClient();
  const stations = useQuery({ queryKey: ['stations'], queryFn: () => get<Station[]>('/stations') });
  const caps = useQuery({ queryKey: ['capabilities'], queryFn: () => get<Capability[]>('/capabilities') });
  const users = useQuery({ queryKey: ['users'], queryFn: () => get<User[]>('/users') });
  const [f, setF] = useState({
    code: vehicle?.code ?? '', registration: vehicle?.registration ?? '', name: vehicle?.name ?? '', model: vehicle?.model ?? '',
    type: (vehicle?.type ?? 'AMBULANCE') as VehicleType, stationId: vehicle?.stationId ?? '', driverId: vehicle?.driver?.id ?? '',
    status: (vehicle?.status ?? 'AVAILABLE') as VehicleStatus, capabilityCodes: vehicle?.capabilities ?? [] as string[],
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, driverId: f.driverId || null, ...(vehicle ? {} : { fuelLevel: 100 }) };
      return vehicle ? patch(`/vehicles/${vehicle.id}`, body) : post('/vehicles', body);
    },
    onSuccess: () => { qc.invalidateQueries(); onDone(); },
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vehicle ID"><Input required value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="A-109" /></Field>
        <Field label="Registration"><Input required value={f.registration} onChange={(e) => set('registration', e.target.value)} /></Field>
        <Field label="Name"><Input required value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Model"><Input required value={f.model} onChange={(e) => set('model', e.target.value)} /></Field>
        <Field label="Type"><Select value={f.type} onChange={(e) => set('type', e.target.value as VehicleType)}>{VEHICLE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
        <Field label="Station"><Select required value={f.stationId} onChange={(e) => set('stationId', e.target.value)}><option value="">Select…</option>{stations.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Driver"><Select value={f.driverId} onChange={(e) => set('driverId', e.target.value)}><option value="">Unassigned</option>{users.data?.filter((u) => u.role === 'DRIVER' && (!u.vehicle || u.vehicle.id === vehicle?.id)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
        {vehicle && <Field label="Status" hint="Only valid transitions are accepted."><Select value={f.status} onChange={(e) => set('status', e.target.value as VehicleStatus)}>{VEHICLE_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>}
      </div>
      <fieldset>
        <legend className="mb-1 text-xs font-medium text-mute">Capabilities</legend>
        <div className="flex flex-wrap gap-1.5">
          {caps.data?.map((c) => {
            const on = f.capabilityCodes.includes(c.code);
            return <button type="button" key={c.id} aria-pressed={on} onClick={() => set('capabilityCodes', on ? f.capabilityCodes.filter((x) => x !== c.code) : [...f.capabilityCodes, c.code])} className={cx('rounded-full border px-2.5 py-0.5 text-xs', on ? 'border-brand bg-brand/15 text-brand' : 'border-line text-mute hover:border-brand/60')}>{c.name}</button>;
          })}
        </div>
      </fieldset>
      {save.isError && <ErrorNote message={errorMessage(save.error)} />}
      <div className="flex justify-end gap-2"><Button type="button" onClick={onDone}>Cancel</Button><Button type="submit" variant="primary" busy={save.isPending}>{vehicle ? 'Save changes' : 'Add vehicle'}</Button></div>
    </form>
  );
}
