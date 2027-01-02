// The demo only: a pretend scale and a pretend dryer sensor, so both can be tried without one. And the key of a device, which opens nothing here.
import { DRY_ENOUGH } from './model/drying.ts';
import type { OrgData, Reading } from './types';

const MINUTE = 60000, QUARTER = 15 * MINUTE;
/** A number from 0 to 1 that is always the same for the same moment. */
const wobble = (seed: number) => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); };

/** A truck drives on and stands still: a new one every minute, loaded, or (`empty`) after it was unloaded. */
export function scaleNow(data: OrgData, mill: string, empty: boolean, now = Date.now()): Reading[] {
  return data.devices.filter((d) => d.mill_id === mill && d.kind === 'scale' && !d.deleted_at).map((d) => {
    const truck = Math.floor(now / MINUTE), still = now % MINUTE > 4000, kg = empty ? 2400 + 5 * Math.round(wobble(truck) * 120) : 5800 + 5 * Math.round(wobble(truck) * 700);
    return { id: `${d.id.slice(0, 24)}${String(truck).slice(-10)}${empty ? '0' : '1'}0`, device_id: d.id, at: new Date(now).toISOString(), kg: still ? kg : Math.round((kg * (now % MINUTE)) / 20000) * 5, stable: still, temp_c: null, water_pct: null };
  });
}
/** What the sensor sent since the paddy went in: about 0.9% of water an hour, in air of some 41 degrees. */
export function dryerSince(data: OrgData, device: string, since: string, now = Date.now()): Reading[] {
  const load = data.drying.find((d) => d.device_id === device && !d.deleted_at && d.created_at <= since && (!d.done_at || d.done_at > since));
  const from = Date.parse(since), until = Math.min(now, load?.done_at ? Date.parse(load.done_at) : now);
  if (!load || until <= from) return [];
  return Array.from({ length: Math.floor((until - from) / QUARTER) + 1 }, (_, i) => {
    const hours = i / 4, warm = Math.min(1, hours);
    return {
      id: `${device}-${i}`, device_id: device, at: new Date(from + i * QUARTER).toISOString(), kg: null, stable: null,
      temp_c: Math.round((30 + 11 * warm + 1.6 * wobble(i + from / MINUTE)) * 10) / 10, water_pct: Math.round(Math.max(DRY_ENOUGH - 0.4, Number(load.wet_pct) - 0.9 * Math.max(0, hours - 0.5) - 0.2 * wobble(i)) * 10) / 10,
    };
  });
}
export const pretendKey = (): string => `giling_${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;
