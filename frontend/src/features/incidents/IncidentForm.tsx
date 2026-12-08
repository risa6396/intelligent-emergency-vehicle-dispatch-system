import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorNote, Field, Input, Select, Textarea, cx } from '../../components/ui';
import MapPicker from '../../maps/MapPicker';
import { errorMessage, get, post } from '../../services/api';
import type { Capability, Incident, IncidentType, LatLng, Priority, Recommendation, VehicleType } from '../../types';
import { INCIDENT_TYPES, PRIORITIES, VEHICLE_TYPES, humanize } from '../../utils/format';

export interface CreatedIncident { incident: Incident; recommendation: Recommendation }

export default function IncidentForm({ onCreated }: { onCreated: (r: CreatedIncident) => void }) {
  const qc = useQueryClient();
  const caps = useQuery({ queryKey: ['capabilities'], queryFn: () => get<Capability[]>('/capabilities') });
  const [type, setType] = useState<IncidentType>('CARDIAC');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<Priority | ''>('');
  const [reason, setReason] = useState('');
  const [people, setPeople] = useState(1);
  const [address, setAddress] = useState('');
  const [loc, setLoc] = useState<LatLng | null>(null);
  const [service, setService] = useState<VehicleType | ''>('');
  const [selectedCaps, setSelectedCaps] = useState<string[]>([]);
  const [localError, setLocalError] = useState('');

  const create = useMutation({
    mutationFn: () => post<CreatedIncident>('/incidents', {
      type, description, peopleAffected: people, lat: loc!.lat, lon: loc!.lon, address: address || 'Pinned location',
      ...(severity ? { severity, severityReason: reason || undefined } : {}),
      ...(service ? { requiredService: service } : {}),
      ...(selectedCaps.length ? { requiredCapabilities: selectedCaps } : {}),
    }),
    onSuccess: (r) => { qc.invalidateQueries(); onCreated(r); },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loc) return setLocalError('Click the map to set the incident location.');
    setLocalError('');
    create.mutate();
  };

  return (
    <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2" aria-label="Create incident">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Incident type"><Select value={type} onChange={(e) => setType(e.target.value as IncidentType)}>{INCIDENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          <Field label="People affected"><Input type="number" min={0} value={people} onChange={(e) => setPeople(+e.target.value)} /></Field>
        </div>
        <Field label="Description"><Textarea rows={3} required minLength={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was reported, and by whom?" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority" hint="Automatic uses the incident type and people affected."><Select value={severity} onChange={(e) => setSeverity(e.target.value as Priority | '')}><option value="">Automatic</option>{PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</Select></Field>
          <Field label="Required vehicle" hint="Automatic picks from the incident type."><Select value={service} onChange={(e) => setService(e.target.value as VehicleType | '')}><option value="">Automatic</option>{VEHICLE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
        </div>
        {severity && <Field label="Reason for setting the priority manually"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-mute">Required capabilities <span className="font-normal">(leave empty for automatic)</span></legend>
          <div className="flex flex-wrap gap-1.5">
            {caps.data?.map((c) => {
              const on = selectedCaps.includes(c.code);
              return <button type="button" key={c.id} aria-pressed={on} onClick={() => setSelectedCaps(on ? selectedCaps.filter((x) => x !== c.code) : [...selectedCaps, c.code])} className={cx('rounded-full border px-2.5 py-0.5 text-xs', on ? 'border-brand bg-brand/15 text-brand' : 'border-line text-mute hover:border-brand/60')}>{c.name}</button>;
            })}
          </div>
        </fieldset>
      </div>
      <div className="space-y-3">
        <Field label="Location" hint={loc ? `${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)}` : 'Click the map to place the incident.'}><MapPicker value={loc} onChange={setLoc} height={230} /></Field>
        <Field label="Address or landmark"><Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Near Cubbon Road junction" /></Field>
        {(localError || create.isError) && <ErrorNote message={localError || errorMessage(create.error)} />}
        <Button type="submit" variant="primary" busy={create.isPending} className="w-full">Create incident and find vehicles</Button>
      </div>
    </form>
  );
}
