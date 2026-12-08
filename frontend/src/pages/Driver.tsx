import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button, ErrorNote, Field, Input, Modal, Panel, PriorityBadge, Spinner, StatusBadge } from '../components/ui';
import LiveMap from '../maps/LiveMap';
import { errorMessage, get, patch, post } from '../services/api';
import { getSocket } from '../services/socket';
import type { Dispatch, Vehicle, VehicleStatus } from '../types';
import { humanize, km, minutes } from '../utils/format';

type Action = 'accept' | 'start' | 'arrive' | 'complete';

export default function Driver() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['driver'], queryFn: () => get<{ vehicle: Vehicle; assignment: Dispatch | null }>('/driver/overview'), refetchInterval: 10000, retry: false });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['driver'] }); qc.invalidateQueries({ queryKey: ['vehicles'] }); };
  const act = useMutation({ mutationFn: (a: Action) => post(`/driver/assignment/${a}`), onSuccess: refresh });
  const setStatus = useMutation({ mutationFn: (status: VehicleStatus) => patch('/driver/status', { status }), onSuccess: refresh });
  const [delayOpen, setDelayOpen] = useState(false);
  const [delay, setDelay] = useState({ minutes: '5', reason: '' });
  const sendDelay = useMutation({ mutationFn: () => post('/driver/delay', { minutes: +delay.minutes, reason: delay.reason }), onSuccess: () => { setDelayOpen(false); refresh(); } });
  const [sharing, setSharing] = useState(false);
  const watch = useRef<number | null>(null);

  useEffect(() => {
    if (!sharing || !navigator.geolocation) return;
    watch.current = navigator.geolocation.watchPosition((p) => getSocket()?.emit('vehicle:location', { lat: p.coords.latitude, lon: p.coords.longitude, speed: (p.coords.speed ?? 0) * 3.6, heading: p.coords.heading ?? 0 }), () => setSharing(false), { enableHighAccuracy: true, maximumAge: 2000 });
    return () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); };
  }, [sharing]);

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorNote message={errorMessage(q.error)} />;
  const { vehicle: v, assignment: a } = q.data;
  const next: { action: Action; label: string } | null = !a ? null : a.status === 'DISPATCHED' ? (a.acceptedAt ? { action: 'start', label: 'Start journey' } : { action: 'accept', label: 'Accept assignment' }) : a.status === 'EN_ROUTE' ? { action: 'arrive', label: 'Arrived on scene' } : a.status === 'ARRIVED' ? { action: 'complete', label: 'Complete assignment' } : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3"><h1 className="text-xl font-semibold">My assignment</h1><span className="num text-lg font-semibold">{v.code}</span><StatusBadge value={v.status} /></div>
      {a ? (
        <Panel title="Current emergency">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2"><span className="text-2xl font-semibold">{humanize(a.incidentType ?? '')}</span>{a.severity && <PriorityBadge value={a.severity} />}<span className="num text-mute">{a.incidentCode}</span></div>
            <dl className="grid grid-cols-3 gap-3">
              <div className="col-span-3"><dt className="text-xs text-mute">Destination</dt><dd className="text-lg">{a.destination?.address}</dd></div>
              <div><dt className="text-xs text-mute">Distance</dt><dd className="num text-2xl font-semibold">{km(a.distanceKm)}</dd></div>
              <div><dt className="text-xs text-mute">ETA</dt><dd className="num text-2xl font-semibold">{a.status === 'ARRIVED' ? '—' : minutes(a.etaMinutes)}</dd></div>
              <div><dt className="text-xs text-mute">Status</dt><dd><StatusBadge value={a.status} /></dd></div>
            </dl>
            {a.delayMinutes > 0 && <p className="text-sm text-high">Delay reported: {a.delayMinutes} min</p>}
            <div className="grid grid-cols-2 gap-2">
              {next && <Button variant="primary" className="col-span-2 py-3 text-base" busy={act.isPending} onClick={() => act.mutate(next.action)}>{next.label}</Button>}
              {['DISPATCHED', 'EN_ROUTE'].includes(a.status) && <Button variant="danger" className="col-span-2" onClick={() => setDelayOpen(true)}>Report emergency delay</Button>}
            </div>
          </div>
        </Panel>
      ) : (
        <Panel title="No active assignment">
          <p className="mb-3 text-sm text-mute">You will be notified here the moment a dispatcher assigns you to an incident.</p>
          <div className="flex flex-wrap gap-2">
            {(['AVAILABLE', 'OFFLINE'] as VehicleStatus[]).filter((s) => s !== v.status).map((s) => <Button key={s} busy={setStatus.isPending} onClick={() => setStatus.mutate(s)}>Go {s === 'AVAILABLE' ? 'available' : 'offline'}</Button>)}
          </div>
        </Panel>
      )}
      {(act.isError || setStatus.isError) && <ErrorNote message={errorMessage(act.error ?? setStatus.error)} />}
      <Panel title="Share my location"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sharing} onChange={(e) => setSharing(e.target.checked)} />Send my device position to the control room{!navigator.geolocation && ' (not supported on this device)'}</label></Panel>
      <div className="h-72"><LiveMap focus={{ lat: v.lat, lon: v.lon }} zoom={14} /></div>
      {delayOpen && (
        <Modal title="Report emergency delay" onClose={() => setDelayOpen(false)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); sendDelay.mutate(); }}>
            <Field label="Expected extra minutes"><Input type="number" min={1} max={120} required value={delay.minutes} onChange={(e) => setDelay({ ...delay, minutes: e.target.value })} /></Field>
            <Field label="What happened?"><Input required minLength={2} value={delay.reason} onChange={(e) => setDelay({ ...delay, reason: e.target.value })} placeholder="Road partially blocked by a fallen tree" /></Field>
            {sendDelay.isError && <ErrorNote message={errorMessage(sendDelay.error)} />}
            <Button type="submit" variant="danger" busy={sendDelay.isPending} className="w-full">Notify dispatch</Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
