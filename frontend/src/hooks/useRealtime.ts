import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { connectSocket, disconnectSocket } from '../services/socket';
import { useAuthStore } from '../store/authStore';
import { useLiveStore } from '../store/liveStore';
import type { AppNotification, DemoStep, SimState, Vehicle } from '../types';

/** Subscribes to every Socket.IO event once per session and folds it into the query cache. */
export function useRealtime() {
  const token = useAuthStore((s) => s.token);
  const qc = useQueryClient();

  useEffect(() => {
    if (!token) return;
    const s = connectSocket(token);
    const { setConnected, toast, addDemoStep } = useLiveStore.getState();
    const refresh = (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('VEHICLE_LOCATION_UPDATED', (p: Pick<Vehicle, 'id' | 'lat' | 'lon' | 'speed' | 'heading'>) => {
      qc.setQueryData<Vehicle[]>(['vehicles'], (old) => old?.map((v) => (v.id === p.id ? { ...v, lat: p.lat, lon: p.lon, speed: p.speed, heading: p.heading } : v)));
    });
    s.on('VEHICLE_STATUS_CHANGED', () => refresh('vehicles', 'analytics'));
    s.on('INCIDENT_CREATED', () => refresh('incidents', 'analytics'));
    s.on('INCIDENT_UPDATED', (p: { id?: string }) => {
      refresh('incidents', 'dispatch', 'vehicles');
      if (p?.id) qc.invalidateQueries({ queryKey: ['incident', p.id] });
    });
    s.on('VEHICLE_DISPATCHED', () => refresh('incidents', 'dispatch', 'vehicles', 'recommendation'));
    s.on('VEHICLE_ARRIVED', () => refresh('incidents', 'dispatch', 'vehicles'));
    s.on('INCIDENT_RESOLVED', () => refresh('incidents', 'dispatch', 'vehicles', 'analytics'));
    s.on('ROUTE_RECALCULATED', (p: { vehicleCode: string; changed: boolean }) => {
      refresh('dispatch');
      toast({ tone: 'warn', title: `${p.vehicleCode} rerouted`, body: p.changed ? 'Route changed because of road conditions.' : 'ETA updated for traffic.' });
    });
    s.on('ROAD_BLOCKED', () => refresh('roads'));
    s.on('ROAD_UPDATED', () => refresh('roads'));
    s.on('CRITICAL_ALERT', (p: { code: string; type: string; address: string }) =>
      toast({ tone: 'crit', title: `Critical: ${p.code}`, body: `${p.type.toLowerCase()} at ${p.address}` }),
    );
    s.on('NOTIFICATION_CREATED', (n: AppNotification) => {
      refresh('notifications');
      if (n.type !== 'CRITICAL_INCIDENT') toast({ tone: n.severity === 'CRITICAL' ? 'crit' : 'info', title: n.title, body: n.message });
    });
    s.on('DEMO_STEP', (d: DemoStep) => addDemoStep(d));
    s.on('SIMULATION_STATE', (st: SimState) => qc.setQueryData(['sim'], st));
    s.on('ANALYTICS_UPDATED', () => refresh('analytics'));

    return () => {
      s.removeAllListeners();
      disconnectSocket();
      setConnected(false);
    };
  }, [token, qc]);
}
