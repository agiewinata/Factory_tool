// One mill: its prices and yield, profit, stock, machines, and the snapshot its card and screen show.
import type { Id, Item, Machine, Mill, MillingRun, OrgData, Purchase, Sale } from '../types';
import { waiting } from './approvals.ts';
import { live, memo, n } from './basics.ts';
import { dayOf, inMill, onDay, windowSum } from './daily.ts';
import { breakEven, costPerKg, margin } from './price.ts';
import { dayKey, daysBetween, hourOf } from './time.ts';

export interface Terms {
  paddy: number | null; sell: number | null; yield: number | null; proc: number; byp: number;
  /** Is the milling cost the real one, from the recorded expenses? */
  procReal: boolean;
  /** For how many days expenses have been recorded (see COST_DAYS). */
  costDays: number;
}
export type StockByItem = Record<Item, number>;
export interface MachineState { id: Id; name: string; since: number; every: number; frac: number; state: 'due' | 'soon' | 'ok' }
export interface MillSnapshot {
  id: Id; name: string; cap: number; mill: Mill; day: string; terms: Terms;
  margin: number | null; breakEven: number | null; cost: number | null;
  riceKg: number; paddyInKg: number; paddyMilledKg: number; yieldToday: number | null; shippedKg: number; profitToday: number | null;
  running: boolean; stock: StockByItem; hours: number[]; buysToday: Purchase[]; farmersToday: number;
  machines: MachineState[]; quality: MillingRun | null;
}

const riceSales = (rows: Sale[]): Sale[] => rows.filter((r) => (r.item || 'rice') === 'rice');

/** The real milling cost counts from here on. Before that a month's wages and electricity may still be missing, and the cost would look far too low. */
export const COST_DAYS = 28;
/** The first day an expense was recorded at each mill. */
const firstSpent = (data: OrgData) => memo(data, 'spent', () => {
  const first = new Map<Id, string>();
  for (const r of live(data.expenses)) {
    const day = String(r.spent_on || '').slice(0, 10), known = first.get(r.mill_id);
    if (day && !waiting(r) && (!known || day < known)) first.set(r.mill_id, day);
  }
  return first;
});

/**
 * Prices and yield over the 30 days up to `day` (the numbers the profit sums use).
 * Milling cost per kg: the real cost (expenses / rice kg) once expenses were recorded for a full month,
 * otherwise the number typed in the mill's settings.
 */
export function millTerms(data: OrgData, mill: Mill, day: string, days = 30): Terms {
  const w = windowSum(data, [mill.id], day, days);
  const first = firstSpent(data).get(mill.id), costDays = first && first <= day ? daysBetween(first, day) + 1 : 0;
  const real = costDays >= COST_DAYS && w.costRp > 0 && w.riceKg > 0;
  return {
    paddy: w.buyKg > 0 ? w.buyRp / w.buyKg : null,
    sell: w.saleKg > 0 ? w.saleRp / w.saleKg : null,
    yield: w.paddyKg > 0 ? (w.riceKg / w.paddyKg) * 100 : null,
    proc: real ? w.costRp / w.riceKg : n(mill.milling_cost_per_kg),
    procReal: real,
    costDays,
    byp: n(mill.byproduct_per_kg),
  };
}

/** Profit for one mill on one day: rice milled that day x profit per kg at that time's prices. */
export function dayProfit(data: OrgData, mill: Mill, day: string): number | null {
  const rice = dayOf(data, mill.id, day).riceKg;
  if (!rice) return 0;
  const g = margin(millTerms(data, mill, day));
  return g == null ? null : rice * g;
}

/** Stock per item in kg: what the server added up, plus records still waiting to be sent. */
export function millStock(data: OrgData, millId: Id): StockByItem {
  const s: StockByItem = { paddy: 0, rice: 0, broken: 0, bran: 0, husk: 0 };
  for (const r of data.stock || []) if (r.mill_id === millId && r.item in s) s[r.item] += n(r.kg);
  for (const r of inMill(data.buys, millId)) if (r._pending) s.paddy += n(r.net_kg);
  for (const r of inMill(data.runs, millId)) if (r._pending) {
    s.paddy -= n(r.paddy_kg); s.rice += n(r.rice_kg); s.broken += n(r.broken_kg); s.bran += n(r.bran_kg); s.husk += n(r.husk_kg);
  }
  for (const r of inMill(data.sales, millId)) if (r._pending && (r.item || 'rice') in s) s[r.item || 'rice'] -= n(r.kg);
  for (const r of inMill(data.adj, millId)) if (r._pending && r.item in s) s[r.item] += n(r.kg);
  return s;
}

/** Rice made today, cumulative by hour (for the little line on each mill card). */
export function riceByHour(data: OrgData, millId: Id, day: string): number[] {
  const h = Array(24).fill(0);
  for (const r of onDay(inMill(data.runs, millId), day)) h[hourOf(r.created_at)] += n(r.rice_kg);
  for (let i = 1; i < 24; i++) h[i] += h[i - 1];
  return h;
}

export function machineState(m: Machine, day: string): MachineState {
  const since = Math.max(0, daysBetween(m.last_service_on, day));
  const frac = since / Math.max(1, n(m.service_every_days));
  return { id: m.id, name: m.name, since, every: n(m.service_every_days), frac, state: frac >= 1 ? 'due' : frac >= 0.85 ? 'soon' : 'ok' };
}

/** Everything one mill card and the mill screen need. */
export function millSnapshot(data: OrgData, mill: Mill, now = Date.now()): MillSnapshot {
  const day = dayKey(now);
  const buysT = onDay(inMill(data.buys, mill.id), day);
  const runsT = onDay(inMill(data.runs, mill.id), day);
  const salesT = onDay(inMill(data.sales, mill.id), day);
  const terms = millTerms(data, mill, day);
  const riceKg = runsT.reduce((a, r) => a + n(r.rice_kg), 0);
  const paddyMilled = runsT.reduce((a, r) => a + n(r.paddy_kg), 0);
  const g = margin(terms);
  const ranRecently = live(data.runs).some((r) => r.mill_id === mill.id && now - (new Date(r.created_at) as any) < 3 * 3600000);
  const lastQ = [...inMill(data.runs, mill.id)].filter((r) => r.head_rice_pct != null || r.broken_pct != null)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null;
  return {
    id: mill.id,
    name: mill.name,
    cap: n(mill.capacity_t_day),
    mill,
    day,
    terms,
    margin: g,
    breakEven: breakEven(terms),
    cost: costPerKg(terms),
    riceKg,
    paddyInKg: buysT.reduce((a, r) => a + n(r.net_kg), 0),
    paddyMilledKg: paddyMilled,
    yieldToday: paddyMilled > 0 ? (riceKg / paddyMilled) * 100 : null,
    shippedKg: riceSales(salesT).reduce((a, r) => a + n(r.kg), 0),
    profitToday: riceKg ? (g == null ? null : riceKg * g) : 0,
    running: riceKg > 0 || ranRecently,
    stock: millStock(data, mill.id),
    hours: riceByHour(data, mill.id, day),
    buysToday: buysT.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    farmersToday: new Set(buysT.map((r) => r.farmer_id)).size,
    machines: live(data.machines).filter((m) => m.mill_id === mill.id).map((m) => machineState(m, day)),
    quality: lastQ,
  };
}
