// The dryer: what went in and came out, and whether the weight that is gone is only water.
import type { DryingLoad, Fuel, OrgData, Reading } from '../types';
import { live, memo, n } from './basics.ts';
import { kilos } from './toll.ts';

export const FUELS: Fuel[] = ['husk', 'diesel', 'gas', 'wood', 'electric'];
/** Paddy is dry enough to mill and keep at 14%. */
export const DRY_ENOUGH = 14;
/** Air hotter than this breaks the grains (FAO, flat-bed dryers: 43 degrees at most). */
export const TOO_HOT = 43;
/** More than this much dry paddy gone besides the water is worth a look. */
const LOSS_OK = 2;

/** What is left of wet paddy when only water leaves it: the dry grain stays the same. */
export const dryWeight = (kg: number, from: number, to: number): number => (kg * (100 - from)) / (100 - to);

export interface DryRow extends DryingLoad {
  who: string | null; hours: number; /** Water that went out, and what is missing besides it (below 0: more came out than can be). */ waterKg: number; lostKg: number; lostPct: number; lossy: boolean;
  /** Percent of water per hour, and fuel for each ton of wet paddy. */
  perHour: number | null; fuelPerTon: number | null;
}
/** Every load on this phone: the ones that are drying first, then the newest. */
export function dryRows(data: OrgData, now = Date.now()): DryRow[] {
  return memo(data, `dry|${Math.floor(now / 600000)}`, () => {
    const owners = new Map((data.tollOwners ?? []).map((o) => [o.id, o.name])), lots = new Map((data.tollLots ?? []).map((l) => [l.id, owners.get(l.owner_id) ?? '–']));
    return live(data.drying).map((d): DryRow => {
      const wet = n(d.wet_kg), dry = n(d.dry_kg), hours = Math.max(0, ((d.done_at ? Date.parse(d.done_at) : now) - Date.parse(d.created_at)) / 3600000);
      const should = d.done_at ? dryWeight(wet, n(d.wet_pct), n(d.dry_pct)) : wet, lostKg = d.done_at ? kilos(should - dry) : 0, lostPct = should ? (lostKg / should) * 100 : 0;
      return {
        ...d, who: d.lot_id ? lots.get(d.lot_id) ?? '–' : null, hours, waterKg: kilos(wet - should), lostKg, lostPct, lossy: lostPct > LOSS_OK,
        perHour: d.done_at && hours ? (n(d.wet_pct) - n(d.dry_pct)) / hours : null, fuelPerTon: d.fuel_amount != null && wet ? n(d.fuel_amount) / (wet / 1000) : null,
      };
    }).sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at) || (a.created_at < b.created_at ? 1 : -1));
  });
}

/** What the sensor says: the last numbers, and when the paddy will be dry if it goes on like this. Null: nothing to say yet. */
export interface DryForecast { water: number | null; temp: number | null; hot: boolean; dry: boolean; /** Hours to go. */ hours: number | null }
export function forecast(readings: Reading[]): DryForecast {
  const last = <K extends 'temp_c' | 'water_pct'>(key: K) => { const r = readings.findLast((x) => x[key] != null); return r ? n(r[key]) : null; };
  const wet = readings.filter((r) => r.water_pct != null), water = last('water_pct'), temp = last('temp_c');
  // How fast the water goes: a straight line through the last readings, at least an hour of them.
  const from = wet.length ? Date.parse(wet.at(-1)!.at) - 4 * 3600000 : 0, points = wet.filter((r) => Date.parse(r.at) >= from).map((r) => [(Date.parse(r.at) - from) / 3600000, n(r.water_pct)]);
  let hours: number | null = null;
  if (points.length >= 3 && points.at(-1)![0] - points[0][0] >= 1) {
    const mx = points.reduce((a, [x]) => a + x, 0) / points.length, my = points.reduce((a, [, y]) => a + y, 0) / points.length;
    const slope = points.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / points.reduce((a, [x]) => a + (x - mx) ** 2, 0);
    if (slope < -0.05 && water! > DRY_ENOUGH) hours = (DRY_ENOUGH - water!) / slope;
  }
  return { water, temp, hot: temp != null && temp > TOO_HOT, dry: water != null && water <= DRY_ENOUGH, hours };
}
