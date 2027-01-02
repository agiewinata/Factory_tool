// The harvest calendar: which farmers harvest when, and how much paddy that is next to what the mill needs.
import type { Id, OrgData, Planting } from '../types';
import { live, memo, n } from './basics.ts';
import { windowSum } from './daily.ts';
import { addDays, dayKey, daysBetween, weekdayOf } from './time.ts';

/** When nothing else is known: transplanted rice is ripe about a hundred days later, and a hectare gives about 5.5 tons. Anyone can type better numbers. */
export const DAYS_TO_HARVEST = 100, KG_PER_HA = 5500;
/** Call a farmer this many days before the harvest. */
const CALL_BEFORE = 10;

export interface PlantingRow extends Planting { farmer: string; phone: string | null; /** Days until the harvest; below 0 it should be over. */ days: number; call: boolean }
/** Every harvest that is still to come, the next one first. */
export function plantingRows(data: OrgData, now = Date.now()): PlantingRow[] {
  return memo(data, `plant|${dayKey(now)}`, () => {
    const today = dayKey(now), farmers = new Map((data.farmers ?? []).map((f) => [f.id, f]));
    return live(data.plantings).filter((p) => !p.closed_at).map((p) => {
      const farmer = farmers.get(p.farmer_id), days = daysBetween(today, p.harvest_on);
      return { ...p, farmer: farmer?.name ?? '–', phone: farmer?.phone ?? null, days, call: !p.called_at && days <= CALL_BEFORE };
    }).sort((a, b) => a.days - b.days);
  });
}

export interface HarvestWeek { from: string; to: string; kg: number; farmers: number }
/** The coming weeks, Monday to Sunday, with the paddy that is expected in each. */
export function harvestWeeks(rows: PlantingRow[], now = Date.now(), weeks = 12): HarvestWeek[] {
  const today = dayKey(now), monday = addDays(today, -weekdayOf(today));
  return Array.from({ length: weeks }, (_, i) => {
    const from = addDays(monday, 7 * i), to = addDays(from, 6), here = rows.filter((r) => r.harvest_on >= from && r.harvest_on <= to);
    return { from, to, kg: here.reduce((a, r) => a + n(r.expected_kg), 0), farmers: new Set(here.map((r) => r.farmer_id)).size };
  });
}
/** What the mill usually mills in a week: the average of the last 30 days. */
export const weeklyNeed = (data: OrgData, mill: Id, now = Date.now()): number => (windowSum(data, [mill], dayKey(now), 30).paddyKg / 30) * 7;
