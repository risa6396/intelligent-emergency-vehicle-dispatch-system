import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import type { LatLng } from '../types';
import { pinIcon } from './icons';

export const DEFAULT_CENTER: [number, number] = [12.9716, 77.6146];
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ATTRIBUTION = '&copy; OpenStreetMap contributors';

function Clicker({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: +e.latlng.lat.toFixed(6), lon: +e.latlng.lng.toFixed(6) }) });
  return null;
}

/** Click anywhere to drop the incident pin. */
export default function MapPicker({ value, onChange, height = 260 }: { value: LatLng | null; onChange: (p: LatLng) => void; height?: number }) {
  return (
    <div className="overflow-hidden rounded-md border border-line" style={{ height }}>
      <MapContainer center={value ? [value.lat, value.lon] : DEFAULT_CENTER} zoom={13} className="h-full w-full" aria-label="Map: click to set the incident location">
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
        <Clicker onPick={onChange} />
        {value && <Marker position={[value.lat, value.lon]} icon={pinIcon} />}
      </MapContainer>
    </div>
  );
}
