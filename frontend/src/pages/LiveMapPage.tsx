import { useState } from 'react';
import LiveMap from '../maps/LiveMap';
import { cx } from '../components/ui';
import { trafficHex, vehicleLetter, vehicleStatusHex } from '../utils/format';

export default function LiveMapPage() {
  const [roads, setRoads] = useState(true);
  return (
    <div className="flex h-full min-h-[32rem] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-mute">
        <h1 className="mr-2 text-xl font-semibold text-ink">Live map</h1>
        {(['AVAILABLE', 'DISPATCHED', 'EN_ROUTE', 'RETURNING', 'MAINTENANCE', 'OFFLINE'] as const).map((s) => <span key={s} className="flex items-center gap-1"><span className="h-3 w-3 rounded-full" style={{ background: vehicleStatusHex(s) }} />{s.replace('_', ' ').toLowerCase()}</span>)}
        <span>Letters: {Object.entries(vehicleLetter).map(([k, l]) => `${l}=${k.replace('_', ' ').toLowerCase()}`).join(', ')}</span>
        <span className="flex items-center gap-2">Traffic: {Object.entries(trafficHex).map(([k, c]) => <span key={k} className="flex items-center gap-1"><span className="inline-block h-1 w-4" style={{ background: c }} />{k.toLowerCase()}</span>)}</span>
        <button aria-pressed={roads} onClick={() => setRoads(!roads)} className={cx('ml-auto rounded border px-2 py-1', roads ? 'border-brand text-brand' : 'border-line')}>Road network</button>
      </div>
      <div className="min-h-0 flex-1"><LiveMap showRoads={roads} /></div>
    </div>
  );
}
