// Several mills over many days: profit per day, paddy price per day, and the best farmers.
import type { Id, Mill, OrgData } from '../types';
import { live, n } from './basics.ts';
import { inWindow, windowSum } from './daily.ts';
import { dayProfit } from './mill.ts';
import { addDays, dayKey } from './time.ts';

export interface DayProfit { day: string; value: number | null; active: boolean }
export interface DayPrice { day: string; price: number | null }
export interface FarmerRank { id: Id; name: string; village: string; yield: number; paddyKg: number; runs: number }

/** Profit per day for the last `days` days, oldest first. Each entry: { day, value } (value null = prices missing). */
export function profitDays(data: OrgData, mills: Mill[], now = Date.now(), days = 7): DayProfit[] {
  const today = dayKey(now);
  const out: DayProfit[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const day = addDays(today, -k);
    let v = 0, missing = false, any = false;
    for (const m of mills) {
      const p = dayProfit(data, m, day);
      if (p == null) missing = true; else { v += p; if (p) any = true; }
    }
    out.push({ day, value: missing && !any ? null : v, active: any });
  }
  return out;
}

/** Average paddy price paid per day, last `days` days (null on days with no purchases). */
export function paddyPriceDays(data: OrgData, millIds: Id[], now = Date.now(), days = 30): DayPrice[] {
  const today = dayKey(now);
  const out: DayPrice[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const day = addDays(today, -k);
    const w = windowSum(data, millIds, day, 1);
    out.push({ day, price: w.buyKg > 0 ? w.buyRp / w.buyKg : null });
  }
  return out;
}

/** Milling yield from each farmer's paddy over the last `days` days, best first. */
export function farmerRanking(data: OrgData, millIds: Id[], now = Date.now(), days = 30): FarmerRank[] {
  const today = dayKey(now), from = addDays(today, -(days - 1));
  const by = new Map<Id, { paddy: number; rice: number; runs: number }>();
  for (const r of inWindow(live(data.runs).filter((r) => millIds.includes(r.mill_id) && r.farmer_id), from, today)) {
    const x = by.get(r.farmer_id!) || { paddy: 0, rice: 0, runs: 0 };
    x.paddy += n(r.paddy_kg); x.rice += n(r.rice_kg); x.runs++;
    by.set(r.farmer_id!, x);
  }
  const names = new Map(live(data.farmers).map((f) => [f.id, f]));
  return [...by.entries()]
    .filter(([id]) => names.has(id))
    .map(([id, x]) => ({ id, name: names.get(id)!.name, village: names.get(id)!.village || '', yield: (x.rice / x.paddy) * 100, paddyKg: x.paddy, runs: x.runs }))
    .sort((a, b) => b.yield - a.yield);
}
