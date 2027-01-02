// One or more mills over many days: profit per day, paddy price per day, and the best farmers.
import type { Id, Mill, OrgData } from '../types';
import { live, n } from './basics.ts';
import { inWindow, windowSum } from './daily.ts';
import { dayProfit } from './mill.ts';
import { addDays, dayKey } from './time.ts';

export interface DayProfit { day: string; value: number | null; /** Something was milled. */ active: boolean; riceKg: number }
export interface ProfitTotal { rp: number; riceKg: number; days: number; good: number; bad: number }
export interface DayPrice { day: string; price: number | null }
export interface FarmerRank { id: Id; name: string; village: string; yield: number; paddyKg: number; runs: number }

/** Profit per day from one day to another, oldest first, for these mills together. The value is null when it cannot be worked out: a price is missing. */
export function profitDays(data: OrgData, mills: Mill[], from: string, to: string): DayProfit[] {
  const out: DayProfit[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const values = mills.map((m) => dayProfit(data, m, day)), known = values.filter((v) => v != null);
    const x = windowSum(data, mills.map((m) => m.id), day, 1);
    out.push({ day, riceKg: x.riceKg, active: x.riceKg + x.tollRiceKg > 0, value: known.length ? known.reduce((a, v) => a + v, 0) : null });
  }
  return out;
}

/** The profit of a week, a month ... with how many days made a profit or a loss. */
export function profitTotal(days: DayProfit[]): ProfitTotal {
  const worked = days.filter((d) => d.active && d.value != null);
  return {
    rp: worked.reduce((a, d) => a + d.value!, 0), riceKg: worked.reduce((a, d) => a + d.riceKg, 0), days: worked.length,
    good: worked.filter((d) => d.value! >= 0).length, bad: worked.filter((d) => d.value! < 0).length,
  };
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
