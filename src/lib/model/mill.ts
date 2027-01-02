// One mill: its prices and yield, profit, stock, machines, and the snapshot its card and screen show.
import type { DayTotals, Id, Item, Machine, Mill, MillingRun, OrgData, Purchase, RiceMade, Sale } from '../types';
import { live, n } from './basics.ts';
import { dayOf, inMill, onDay, windowSum } from './daily.ts';
import { breakEven, costPerKg, margin } from './price.ts';
import { addDays, dayKey, daysBetween, hourOf } from './time.ts';
import { tollResult } from './toll.ts';

export interface Terms { paddy: number | null; sell: number | null; yield: number | null; proc: number; procReal: boolean; byp: number }
export type StockByItem = Record<Item, number>;
export interface MachineState { id: Id; name: string; /** The day of its last service. */ last: string; since: number; every: number; frac: number; state: 'due' | 'soon' | 'ok' }
export interface MillSnapshot {
  id: Id; name: string; cap: number; mill: Mill; day: string; terms: Terms;
  margin: number | null; breakEven: number | null; cost: number | null;
  riceKg: number; /** Rice that was milled for others today. */ tollKg: number; paddyInKg: number; paddyMilledKg: number; yieldToday: number | null; shippedKg: number; profitToday: number | null;
  running: boolean; stock: StockByItem; hours: number[]; buysToday: Purchase[]; farmersToday: number;
  machines: MachineState[]; quality: MillingRun | null;
}

const riceSales = (rows: Sale[]): Sale[] => rows.filter((r) => (r.item || 'rice') === 'rice');

/** Were expenses recorded in every one of the last four weeks? With less, wages or electricity are missing and the cost would look far too low. */
const everyWeek = (data: OrgData, id: Id, day: string) => [0, 7, 14, 21].every((ago) => windowSum(data, [id], addDays(day, -ago), 7).costRp > 0);

/**
 * Prices and yield over the 30 days up to `day` (the numbers the profit sums use).
 * Milling cost per kg: the real cost (expenses / rice kg, also the rice that was milled for others) once expenses are recorded every week,
 * otherwise the number typed in the mill's settings.
 */
export function millTerms(data: OrgData, mill: Mill, day: string, days = 30): Terms {
  const w = windowSum(data, [mill.id], day, days), madeKg = w.riceKg + w.tollRiceKg;
  const real = madeKg > 0 && everyWeek(data, mill.id, day);
  return {
    paddy: w.buyKg > 0 ? w.buyRp / w.buyKg : null,
    sell: w.saleKg > 0 ? w.saleRp / w.saleKg : null,
    yield: w.paddyKg > 0 ? (w.riceKg / w.paddyKg) * 100 : null,
    proc: real ? w.costRp / madeKg : n(mill.milling_cost_per_kg),
    procReal: real,
    byp: n(mill.byproduct_per_kg),
  };
}

/** What milling for others earned: the fee, the rice and by-products that stay here, minus what milling that rice cost. */
const tollProfit = (x: DayTotals, { sell, byp, proc }: Terms): number => x.tollRp + x.tollKeptKg * n(sell) + x.tollExtraKg * byp - x.tollRiceKg * proc;

/** Profit for one mill on one day: rice milled that day x profit per kg at that time's prices, and what milling for others earned. */
export function dayProfit(data: OrgData, mill: Mill, day: string): number | null {
  const x = dayOf(data, mill.id, day);
  if (!x.riceKg && !x.tollRiceKg) return 0;
  const terms = millTerms(data, mill, day), g = x.riceKg ? margin(terms) : 0;
  return g == null ? null : x.riceKg * g + tollProfit(x, terms);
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
  const lots = new Map((data.tollLots ?? []).map((l) => [l.id, l.terms_id])), deals = new Map((data.tollTerms ?? []).map((t) => [t.id, t]));
  for (const r of inMill(data.tollRuns, millId)) if (r._pending) {
    const deal = deals.get(lots.get(r.lot_id)!);
    s.rice += tollResult(r, deal)?.keptKg ?? 0;
    if (deal?.extras === 'mill') { s.broken += n(r.broken_kg); s.bran += n(r.bran_kg); s.husk += n(r.husk_kg); }
  }
  for (const r of inMill(data.adj, millId)) if (r._pending && r.item in s) s[r.item] += n(r.kg);
  return s;
}

/** The rice that was made, and when: from the milling results, or for a gate clerk from the kilos alone. Nobody gets both. */
const riceMade = (data: OrgData, millId: Id): RiceMade[] => [...inMill(data.runs, millId), ...inMill(data.riceToday, millId)];

/** Rice made on a day, cumulative by hour (for the little line on each mill card). */
function riceByHour(made: RiceMade[], day: string): number[] {
  const h = Array(24).fill(0);
  for (const r of onDay(made, day)) h[hourOf(r.created_at)] += n(r.rice_kg);
  for (let i = 1; i < 24; i++) h[i] += h[i - 1];
  return h;
}

export function machineState(m: Machine, day: string): MachineState {
  const since = Math.max(0, daysBetween(m.last_service_on, day));
  const frac = since / Math.max(1, n(m.service_every_days));
  return { id: m.id, name: m.name, last: String(m.last_service_on).slice(0, 10), since, every: n(m.service_every_days), frac, state: frac >= 1 ? 'due' : frac >= 0.85 ? 'soon' : 'ok' };
}

/** Everything one mill card and the mill screen need. */
export function millSnapshot(data: OrgData, mill: Mill, now = Date.now()): MillSnapshot {
  const day = dayKey(now);
  const buysT = onDay(inMill(data.buys, mill.id), day);
  const runsT = onDay(inMill(data.runs, mill.id), day);
  const salesT = onDay(inMill(data.sales, mill.id), day);
  const terms = millTerms(data, mill, day);
  const made = riceMade(data, mill.id), hours = riceByHour(made, day), riceKg = hours[23];
  const paddyMilled = runsT.reduce((a, r) => a + n(r.paddy_kg), 0);
  const g = margin(terms);
  const tollRuns = inMill(data.tollRuns, mill.id), tollKg = onDay(tollRuns, day).reduce((a, r) => a + n(r.rice_kg), 0);
  const ranRecently = [...made, ...tollRuns].some((r) => now - Date.parse(r.created_at) < 3 * 3600000);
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
    tollKg,
    paddyInKg: buysT.reduce((a, r) => a + n(r.net_kg), 0),
    paddyMilledKg: paddyMilled,
    yieldToday: paddyMilled > 0 ? (riceKg / paddyMilled) * 100 : null,
    shippedKg: riceSales(salesT).reduce((a, r) => a + n(r.kg), 0),
    profitToday: dayProfit(data, mill, day),
    running: riceKg + tollKg > 0 || ranRecently,
    stock: millStock(data, mill.id),
    hours,
    buysToday: buysT.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    farmersToday: new Set(buysT.map((r) => r.farmer_id)).size,
    machines: live(data.machines).filter((m) => m.mill_id === mill.id).map((m) => machineState(m, day)),
    quality: lastQ,
  };
}
