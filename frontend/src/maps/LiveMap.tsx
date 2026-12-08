import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { get } from '../services/api';
import type { Dispatch, Incident, RoadNode, RoadSegment, Station, Vehicle } from '../types';
import { humanize, minutes, trafficHex } from '../utils/format';
import { PriorityBadge, StatusBadge } from '../components/ui';
import { incidentIcon, stationIcon, vehicleIcon } from './icons';
import { ATTRIBUTION, DEFAULT_CENTER, TILE_URL } from './MapPicker';

export function useMapData() {
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: () => get<Vehicle[]>('/vehicles') });
  const incidents = useQuery({ queryKey: ['incidents', 'active'], queryFn: () => get<Incident[]>('/incidents', { active: 'true' }) });
  const active = useQuery({ queryKey: ['dispatch', 'active'], queryFn: () => get<Dispatch[]>('/dispatch', { active: 'true' }) });
  const roads = useQuery({ queryKey: ['roads'], queryFn: () => get<{ nodes: RoadNode[]; segments: RoadSegment[] }>('/roads') });
  const stations = useQuery({ queryKey: ['stations'], queryFn: () => get<Station[]>('/stations') });
  return { vehicles: vehicles.data ?? [], incidents: incidents.data ?? [], dispatches: active.data ?? [], roads: roads.data, stations: stations.data ?? [] };
}

interface Props {
  height?: number | string;
  showRoads?: boolean;
  focus?: { lat: number; lon: number };
  zoom?: number;
}

export default function LiveMap({ height = '100%', showRoads = true, focus, zoom = 13 }: Props) {
  const { vehicles, incidents, dispatches, roads, stations } = useMapData();
  const nodeById = useMemo(() => new Map((roads?.nodes ?? []).map((n) => [n.id, n])), [roads]);
  const etaFor = (vehicleId: string) => dispatches.find((d) => d.vehicleId === vehicleId);

  return (
    <div style={{ height }} className="overflow-hidden rounded-lg border border-line">
      <MapContainer center={focus ? [focus.lat, focus.lon] : DEFAULT_CENTER} zoom={zoom} className="h-full w-full" aria-label="Live map of incidents and emergency vehicles">
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />

        {showRoads &&
          roads?.segments.map((s) => {
            const a = nodeById.get(s.sourceId);
            const b = nodeById.get(s.destId);
            if (!a || !b) return null;
            const blocked = s.status === 'BLOCKED';
            return (
              <Polyline key={s.id} positions={[[a.lat, a.lon], [b.lat, b.lon]]}
                pathOptions={{ color: blocked ? '#F0443B' : trafficHex[s.trafficLevel], weight: blocked ? 5 : s.trafficLevel === 'LOW' ? 2 : 4, opacity: blocked ? 0.95 : 0.55, dashArray: blocked ? '6 8' : undefined }}>
                <Tooltip sticky>{s.name}{blocked ? ' — blocked' : s.trafficLevel !== 'LOW' ? ` — ${humanize(s.trafficLevel)} traffic` : ''}</Tooltip>
              </Polyline>
            );
          })}

        {dispatches.map((d) => d.route && (
          <Polyline key={d.id} positions={d.route.points.map((p) => [p.lat, p.lon] as [number, number])} pathOptions={{ color: '#3CC4D6', weight: 4, opacity: 0.9 }} />
        ))}

        {stations.map((s) => (
          <Marker key={s.id} position={[s.lat, s.lon]} icon={stationIcon}><Tooltip>{s.name}</Tooltip></Marker>
        ))}

        {incidents.map((i) => (
          <Marker key={i.id} position={[i.lat, i.lon]} icon={incidentIcon(i.type, i.severity)}>
            <Popup>
              <div className="space-y-1">
                <div className="font-semibold">{i.code} · {humanize(i.type)}</div>
                <div className="flex gap-1"><PriorityBadge value={i.severity} /><StatusBadge value={i.status} /></div>
                <div className="text-xs">{i.address}</div>
                <div className="text-xs">Assigned: {i.dispatches.filter((d) => ['DISPATCHED', 'EN_ROUTE', 'ARRIVED'].includes(d.status)).map((d) => `${d.vehicleCode} (${minutes(d.etaMinutes)})`).join(', ') || 'none yet'}</div>
                <Link className="text-xs text-brand underline" to={`/incidents/${i.id}`}>Open incident</Link>
              </div>
            </Popup>
          </Marker>
        ))}

        {vehicles.filter((v) => v.status !== 'OFFLINE' || true).map((v) => {
          const d = etaFor(v.id);
          return (
            <Marker key={v.id} position={[v.lat, v.lon]} icon={vehicleIcon(v.type, v.status)} opacity={v.status === 'OFFLINE' || v.status === 'MAINTENANCE' ? 0.55 : 1}>
              <Popup>
                <div className="space-y-1">
                  <div className="font-semibold">{v.code} · {humanize(v.type)}</div>
                  <StatusBadge value={v.status} />
                  <div className="text-xs">Speed {Math.round(v.speed)} km/h</div>
                  <div className="text-xs">Assignment: {d ? `${d.incidentCode} · ETA ${minutes(d.etaMinutes)}` : 'none'}</div>
                  <Link className="text-xs text-brand underline" to={`/vehicles/${v.id}`}>Open vehicle</Link>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {focus && <CircleMarker center={[focus.lat, focus.lon]} radius={0} />}
      </MapContainer>
    </div>
  );
}
