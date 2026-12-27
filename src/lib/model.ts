// All the sums live here, in one place, with no screen code, so they can be tested.
// Input is the raw records; output is what the screens show.
import type { PageName } from './pages';
import type {
  Advance, CashCount, Entity, Expense, ExpenseKind, GateVisit, Id, Item, Machine, Membership, Mill, MillingRun,
  MonthTurnover, Order, OrgData, Permit, PermitKind, Person, Purchase, Regime, Role, Sale, TaxSettings,
} from './types';

export type Can = keyof typeof CAN;
export type Moment = string | number | Date;

export interface Prices { paddy?: number | null; yield?: number | null; sell?: number | null; proc?: number | null; byp?: number | null }
export interface Terms { paddy: number | null; sell: number | null; yield: number | null; proc: number; procReal: boolean; byp: number }
export type Verdict = 'buy' | 'wait' | 'even';
export type StockByItem = Record<Item, number>;
export interface MachineState { id: Id; name: string; since: number; every: number; frac: number; state: 'due' | 'soon' | 'ok' }
export interface MillSnapshot {
  id: Id; name: string; cap: number; mill: Mill; day: string; terms: Terms;
  margin: number | null; breakEven: number | null; cost: number | null;
  riceKg: number; paddyInKg: number; paddyMilledKg: number; yieldToday: number | null; shippedKg: number; profitToday: number | null;
  running: boolean; stock: StockByItem; hours: number[]; buysToday: Purchase[]; farmersToday: number;
  machines: MachineState[]; quality: MillingRun | null;
}
export interface DayProfit { day: string; value: number | null; active: boolean }
export interface DayPrice { day: string; price: number | null }
export interface FarmerRank { id: Id; name: string; village: string; yield: number; paddyKg: number; runs: number }
export type GateRow = GateVisit & { waitMin: number };

export interface TaxItem { key: 'final' | 'pph25' | 'pph21' | 'pph23' | 'ppn'; rp: number }
export type TaxWhy = 'regDate' | 'newBadan' | 'yearsUsed' | 'ptOne';
export interface TaxPlan {
  entity: Entity; regime: Regime; final: boolean; tax: number; base: number; monthRp: number; otherRp: number; beforeRp: number;
  yearRp: number; lastYearRp: number; free: number; freeLeft: number; over: boolean; overLast: boolean; until: number | null; why: TaxWhy | null;
}
export interface YearlyReturn { year: number; due: string; daysLeft: number }
export interface TaxMonth {
  month: number; year: number; items: TaxItem[]; total: number; payBy: string; reportBy: string; daysLeft: number; plan: TaxPlan; yearly: YearlyReturn;
}
export type PermitRow = Permit & { daysLeft: number | null; state: 'gone' | 'soon' | 'ok' | 'none' };

export interface TimelineEvent {
  id: Id; table: 'gate_visits' | 'paddy_purchases' | 'milling_runs' | 'sales'; millId: Id; at: string;
  kind: 'truck' | 'buy' | 'mill' | 'sell'; mill: string; pending: boolean;
  plate?: string; who?: string; kg?: number; yield?: number; item?: Item;
}
export interface Alert {
  id: string; mill: Id | null; millName?: string; level: 'bad' | 'warn'; kind: string; /** The page to look at. */ go?: PageName;
  [detail: string]: any;
}
export interface Signal {
  id: string; kind: string; level: 'bad' | 'warn'; mill: Id | null; at: string; by?: Id | null;
  [detail: string]: any;
}

type Owing = Partial<Purchase> & Partial<Sale> & { id: Id; mill_id: Id; created_at: string; price_per_kg: number };
export type OwedRow = Owing & { payable: number; days: number };
export interface OwedList { rows: OwedRow[]; total: number }
export interface Owed { farmers: OwedList; buyers: OwedList }

export type PeriodKey = 'week' | 'month' | 'lastMonth' | '30' | '90';
export type HistoryKind = 'buys' | 'runs' | 'sales';
type HistoryRecord = Partial<Omit<Purchase, 'farmer_id'>> & Partial<MillingRun> & Partial<Sale> & { id: Id; mill_id: Id; created_at: string };
export type HistoryRow = HistoryRecord & { day: string; mill: string; who: string; total: number | null; yield: number | null };
export interface HistoryTotals { count: number; kg: number; rp: number | null; yield: number | null }

export interface ExpenseSummary {
  rows: Expense[]; total: number; byKind: Record<ExpenseKind, number>; riceKg: number; perKg: number | null; from: string; to: string;
}
export interface AdvanceLeft { left: number; lastGiven: string | null }
export type OrderRow = Order & { deliveredKg: number; leftKg: number; done: boolean; daysLeft: number | null };
export interface DayReportMill {
  id: Id; name: string; paddyKg: number; paddyRp: number; riceKg: number; milledKg: number; yield: number | null;
  saleKg: number; saleRp: number; costRp: number; profit: number | null; stock: StockByItem;
}
export interface DayReport {
  day: string; per: DayReportMill[];
  total: { paddyKg: number; paddyRp: number; riceKg: number; saleRp: number; costRp: number; profit: number | null };
  owedFarmers: number; owedBuyers: number; advancesLeft: number; ordersOpen: number;
}
export interface Approvals { adv: Advance[]; exp: Expense[]; pay: Purchase[]; count: number }
export type CashRow = CashCount & { diff: number | null };

interface DayTotals { buyKg: number; buyRp: number; paddyKg: number; riceKg: number; saleKg: number; saleRp: number; costRp: number }
type Rows<T> = T[] | null | undefined;
type Dated = { created_at: string };
type Hideable = { deleted_at?: string | null };

export const TZ = 'Asia/Jakarta';
const DAY = 86400000;
const n = (v: unknown): number => (v == null || v === '' ? 0 : Number(v));
const live = <T extends Hideable>(rows: Rows<T>): T[] => (rows || []).filter((r) => !r.deleted_at);

// Jakarta has been UTC+7 all year, with no summer time, since 1964, so a fixed offset is exact
// and thousands of times faster than asking the browser's time-zone database for every record.
const JKT = 7 * 3600000;
const ms = (ts: Moment): number => (typeof ts === 'number' ? ts : ts instanceof Date ? ts.getTime() : Date.parse(ts));
/** 'YYYY-MM-DD' of a moment, in Jakarta time. */
export function dayKey(ts: Moment): string {
  return new Date(ms(ts) + JKT).toISOString().slice(0, 10);
}
/** Hour 0-23 in Jakarta time. */
export function hourOf(ts: Moment): number {
  return new Date(ms(ts) + JKT).getUTCHours();
}
/** 'HH.MM' in Jakarta time. */
export function clock(ts: Moment): string {
  const d = new Date(ms(ts) + JKT);
  return String(d.getUTCHours()).padStart(2, '0') + '.' + String(d.getUTCMinutes()).padStart(2, '0');
}
/** Day key `k` days before the day key `day`. */
export function addDays(day: string, k: number): string {
  const d = new Date(day + 'T12:00:00Z');
  return new Date(d.getTime() + k * DAY).toISOString().slice(0, 10);
}
/** Whole days from day key a to day key b. */
export function daysBetween(a: string, b: string): number {
  return Math.round(((new Date(b + 'T12:00:00Z') as any) - (new Date(a + 'T12:00:00Z') as any)) / DAY);
}

// ------------------------------------------------------------ the core sums

/**
 * Profit or loss on one kg of rice.
 * profit per kg = selling price + by-products - paddy price / yield - milling cost
 * c = { paddy, yield (percent), sell, proc, byp }
 */
export function margin(c: Prices | null | undefined): number | null {
  if (!c || !(n(c.yield) > 0) || c.paddy == null || c.sell == null) return null;
  return n(c.sell) + n(c.byp) - n(c.paddy) / (n(c.yield) / 100) - n(c.proc);
}
/** Highest paddy price that still breaks even: (sell + by-products - milling cost) x yield. */
export function breakEven(c: Prices | null | undefined): number | null {
  if (!c || !(n(c.yield) > 0) || c.sell == null) return null;
  return ((n(c.sell) + n(c.byp) - n(c.proc)) * n(c.yield)) / 100;
}
/** Cost of one kg of rice: paddy / yield + milling cost. */
export function costPerKg(c: Prices | null | undefined): number | null {
  if (!c || !(n(c.yield) > 0) || c.paddy == null) return null;
  return n(c.paddy) / (n(c.yield) / 100) + n(c.proc);
}
/** 'buy', 'wait' or 'even', with Rp60 per kg either side counted as break-even. */
export function verdict(g: number | null | undefined): Verdict | null {
  if (g == null) return null;
  return g > 60 ? 'buy' : g < -60 ? 'wait' : 'even';
}
/** Weighted average price; null when there is nothing to average. */
export function avgPrice(rows: Record<string, any>[], kgKey = 'kg', priceKey = 'price_per_kg'): number | null {
  let kg = 0, rp = 0;
  for (const r of rows) { kg += n(r[kgKey]); rp += n(r[kgKey]) * n(r[priceKey]); }
  return kg > 0 ? rp / kg : null;
}

// ------------------------------------------------------------ per mill

/** An advance or expense the owner has not approved yet (rows saved before approvals existed have no field). */
export const waiting = (r: { approved_at?: string | null }): boolean => r.approved_at === null;
const inMill = <T extends Hideable & { mill_id?: Id | null }>(rows: Rows<T>, id: Id): T[] => live(rows).filter((r) => r.mill_id === id);
// Each record's day is worked out once and remembered.
const DAYS = new WeakMap<object, string>();
const dk = (r: Dated): string => { let v = DAYS.get(r); if (v === undefined) { v = dayKey(r.created_at); DAYS.set(r, v); } return v; };
const onDay = <T extends Dated>(rows: T[], day: string): T[] => rows.filter((r) => dk(r) === day);
const inWindow = <T extends Dated>(rows: T[], from: string, to: string): T[] => rows.filter((r) => { const d = dk(r); return d >= from && d <= to; });
const riceSales = (rows: Sale[]): Sale[] => rows.filter((r) => (r.item || 'rice') === 'rice');

// Daily totals per mill, added up once for each set of records: mill -> day -> totals.
const BUCKETS = new WeakMap<object, Map<Id, Map<string, DayTotals>>>();
const emptyDay = (): DayTotals => ({ buyKg: 0, buyRp: 0, paddyKg: 0, riceKg: 0, saleKg: 0, saleRp: 0, costRp: 0 });
function buckets(data: OrgData): Map<Id, Map<string, DayTotals>> {
  let b = BUCKETS.get(data);
  if (b) return b;
  b = new Map();
  const at = (r: Dated & { mill_id: Id }, day?: string): DayTotals => {
    let m = b.get(r.mill_id);
    if (!m) b.set(r.mill_id, (m = new Map()));
    const d = day || dk(r);
    let x = m.get(d);
    if (!x) m.set(d, (x = emptyDay()));
    return x;
  };
  for (const r of live(data.buys)) { const x = at(r); x.buyKg += n(r.net_kg); x.buyRp += n(r.net_kg) * n(r.price_per_kg); }
  for (const r of live(data.runs)) { const x = at(r); x.paddyKg += n(r.paddy_kg); x.riceKg += n(r.rice_kg); }
  for (const r of live(data.sales)) if ((r.item || 'rice') === 'rice') { const x = at(r); x.saleKg += n(r.kg); x.saleRp += n(r.kg) * n(r.price_per_kg); }
  for (const r of live(data.expenses)) if (r.spent_on && !waiting(r)) at(r, String(r.spent_on).slice(0, 10)).costRp += n(r.amount_rp);
  BUCKETS.set(data, b);
  return b;
}
const NONE = emptyDay();
const dayOf = (data: OrgData, millId: Id, day: string): DayTotals => buckets(data).get(millId)?.get(day) || NONE;
/** Totals for the `days` days ending on `day`. */
function windowSum(data: OrgData, millIds: Id[], day: string, days: number): DayTotals {
  const s = emptyDay();
  for (let k = 0; k < days; k++) {
    const d = addDays(day, -k);
    for (const id of millIds) { const x = dayOf(data, id, d); for (const f in s) s[f as keyof DayTotals] += x[f as keyof DayTotals]; }
  }
  return s;
}

/**
 * Prices and yield over the 30 days up to `day` (the numbers the profit sums use).
 * Milling cost per kg: when expenses were recorded in those 30 days and rice was milled, it is the
 * real cost (expenses / rice kg); otherwise the number typed in the mill's settings.
 */
export function millTerms(data: OrgData, mill: Mill, day: string, days = 30): Terms {
  const w = windowSum(data, [mill.id], day, days);
  const real = w.costRp > 0 && w.riceKg > 0;
  return {
    paddy: w.buyKg > 0 ? w.buyRp / w.buyKg : null,
    sell: w.saleKg > 0 ? w.saleRp / w.saleKg : null,
    yield: w.paddyKg > 0 ? (w.riceKg / w.paddyKg) * 100 : null,
    proc: real ? w.costRp / w.riceKg : n(mill.milling_cost_per_kg),
    procReal: real,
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

// ------------------------------------------------------------ across mills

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

/** Trucks that came in and have not been weighed yet. */
export function gateQueue(data: OrgData, millIds: Id[], now = Date.now()): GateRow[] {
  const since = now - 2 * DAY;
  return live(data.gate)
    .filter((v) => millIds.includes(v.mill_id) && !v.done_at && (new Date(v.arrived_at) as any) > since)
    .map((v) => ({ ...v, waitMin: Math.max(0, Math.floor((now - (new Date(v.arrived_at) as any)) / 60000)) }))
    .sort((a, b) => b.waitMin - a.waitMin);
}

/** The rule for the 0.5% final income tax (PP 55/2022, changed by PP 20/2026 from 22 April 2026). */
export const TAX = {
  rate: 0.005,
  freeRp: 500000000, // a person's first Rp500 juta of sales in a year are free of it
  capRp: 4800000000, // above Rp4,8 miliar a year the business must use the normal rules from next year
  newBadanFrom: '2026-04-22', // CV, firma and PT registered from this day cannot use it
  years: { cv: 4, firma: 4, koperasi: 4, pt: 3 } as Partial<Record<Entity, number>>, // tax years a company may use it (PP 55/2022)
};

/**
 * Tax for the month being paid now. Up to the 15th that is last month's, after it this month's.
 * Under the 0.5% rule it is worked out from the recorded sales (turnover: [{ month: 'YYYY-MM', total_rp }]);
 * PPh 21, 23 and 25 are the amounts typed in Settings. Paid by the 15th; PPh 21 and 23 reported by the 20th.
 * Rice, broken rice and paddy are basic staples, so there is no VAT on them (PP 49/2022).
 */
export function taxMonth(settings: TaxSettings | null | undefined, now = Date.now(), turnover: Rows<MonthTurnover> = null, pending: Rows<Sale> = []): TaxMonth {
  const today = dayKey(now);
  const [y, m, d] = today.split('-').map(Number);
  const pad = (x: number) => String(x).padStart(2, '0');
  const late = d > 15;
  const py = late ? y : m === 1 ? y - 1 : y, pm = late ? m : m === 1 ? 12 : m - 1; // the month being taxed
  const dy = pm === 12 ? py + 1 : py, dm = pm === 12 ? 1 : pm + 1; // the month it is paid in
  const payBy = `${dy}-${pad(dm)}-15`, reportBy = `${dy}-${pad(dm)}-20`;
  const s = settings || {};
  const plan = taxPlan(s, py, pm, turnover, pending);
  const items: TaxItem[] = [
    ...(plan.final ? [{ key: 'final' as const, rp: plan.tax }] : [{ key: 'pph25' as const, rp: n(s.pph25_monthly) }]),
    { key: 'pph21', rp: n(s.pph21_monthly) },
    { key: 'pph23', rp: n(s.pph23_monthly) },
    { key: 'ppn', rp: 0 },
  ];
  return { month: pm, year: py, items, total: items.reduce((a, x) => a + x.rp, 0), payBy, reportBy, daysLeft: daysBetween(today, payBy), plan, yearly: yearlyReturn(s.entity || 'person', now) };
}

/** Sales per month from the server plus sales still waiting on this phone. */
function monthSales(turnover: Rows<MonthTurnover>, pending: Rows<Sale>): Map<string, { total: number; other: number }> {
  const out = new Map<string, { total: number; other: number }>();
  for (const r of turnover || []) out.set(r.month, { total: n(r.total_rp), other: n(r.other_rp) });
  for (const r of pending || []) {
    if (r.deleted_at) continue;
    const k = dayKey(r.created_at || Date.now()).slice(0, 7), x = out.get(k) || { total: 0, other: 0 };
    const rp = n(r.total_rp) || Math.round(n(r.kg) * n(r.price_per_kg));
    x.total += rp;
    if (r.item === 'bran' || r.item === 'husk') x.other += rp;
    out.set(k, x);
  }
  return out;
}

/**
 * How the 0.5% rule applies to this business in year y, month m.
 * { final, tax, base, monthRp, yearRp, beforeRp, free, freeLeft, over, until, why }
 *  final: the 0.5% rule is used for this month. why: a reason it is not (or a thing to check).
 */
export function taxPlan(s: TaxSettings, y: number, m: number, turnover: Rows<MonthTurnover>, pending: Rows<Sale> = []): TaxPlan {
  const entity = s.entity || 'person', regime = s.regime || 'normal';
  const months = monthSales(turnover, pending);
  const key = (k: number) => `${y}-${String(k).padStart(2, '0')}`;
  const prior = Number(s.prior_year) === y ? n(s.prior_turnover_rp) : 0; // sales of this year before the app
  let beforeRp = prior;
  for (let k = 1; k < m; k++) beforeRp += months.get(key(k))?.total || 0;
  const monthRp = months.get(key(m))?.total || 0, otherRp = months.get(key(m))?.other || 0;
  let yearRp = beforeRp + monthRp;
  for (let k = m + 1; k <= 12; k++) yearRp += months.get(key(k))?.total || 0;
  const free = entity === 'person' ? TAX.freeRp : 0;
  // Only the part of this month's sales above the free Rp500 juta (counted from January) is taxed.
  const base = Math.max(0, beforeRp + monthRp - free) - Math.max(0, beforeRp - free);
  const lastYearRp = [...months].filter(([k]) => k.startsWith(`${y - 1}-`)).reduce((a, [, v]) => a + v.total, 0);
  // Which years a company may use it.
  let until: number | null = null, why: TaxWhy | null = null;
  const reg = s.registered_on || null, regYear = reg ? Number(reg.slice(0, 4)) : null;
  if (TAX.years[entity]) {
    if (!reg) why = 'regDate';
    else if (entity !== 'koperasi' && reg >= TAX.newBadanFrom) why = 'newBadan';
    else { until = regYear! + TAX.years[entity]! - 1; if (y > until) why = 'yearsUsed'; }
  } else if (entity === 'pt_one') why = 'ptOne';
  const blocked = why === 'newBadan' || why === 'yearsUsed';
  const final = regime === 'final05' && !blocked;
  return {
    entity, regime, final, tax: final ? Math.floor(base * TAX.rate) : 0, base, monthRp, otherRp, beforeRp, yearRp, lastYearRp,
    free, freeLeft: Math.max(0, free - beforeRp - monthRp), over: yearRp > TAX.capRp, overLast: lastYearRp > TAX.capRp,
    until, why: regime === 'final05' ? why : null,
  };
}

/** When the yearly tax return is due: persons by 31 March, companies by 30 April. */
export function yearlyReturn(entity: Entity, now = Date.now()): YearlyReturn {
  const today = dayKey(now), y = Number(today.slice(0, 4)), md = entity === 'person' ? '03-31' : '04-30';
  // after this year's date has passed, the next one is for this year, due next year
  const due = today <= `${y}-${md}` ? `${y}-${md}` : `${y + 1}-${md}`;
  return { year: Number(due.slice(0, 4)) - 1, due, daysLeft: daysBetween(today, due) };
}

/** Permits a rice mill usually needs, in the order they are usually done. */
export const PERMIT_KINDS: PermitKind[] = ['nib', 'standard', 'env', 'building', 'scale', 'bpjs', 'k3', 'halal', 'food', 'land', 'other'];
/** Which of these to suggest: every company needs these; halal and food permits only for packed rice. */
export const PERMIT_CORE: PermitKind[] = ['nib', 'env', 'building', 'scale', 'bpjs', 'land'];

/**
 * Permits with how many days are left: [{ ...permit, daysLeft, state: 'gone' | 'soon' | 'ok' | 'none' }], soonest first.
 * soon = ends within 60 days. none = no end date (like the NIB).
 */
export function permitRows(data: OrgData, millIds: Id[], now = Date.now()): PermitRow[] {
  return memo(data, `permits:${millIds.join(',')}:${dayKey(now)}`, () => {
    const today = dayKey(now);
    return live(data.permits)
      .filter((p) => !p.mill_id || millIds.includes(p.mill_id))
      .map((p): PermitRow => {
        const daysLeft = p.expires_on ? daysBetween(today, p.expires_on) : null;
        return { ...p, daysLeft, state: daysLeft == null ? 'none' : daysLeft < 0 ? 'gone' : daysLeft <= 60 ? 'soon' : 'ok' };
      })
      .sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || (a.name < b.name ? -1 : 1));
  });
}

/** Today's events across mills, newest last. */
export function timeline(data: OrgData, mills: Mill[], now = Date.now()): TimelineEvent[] {
  const day = dayKey(now), ids = mills.map((m) => m.id), name = new Map(mills.map((m) => [m.id, m.name]));
  const farmers = new Map(live(data.farmers).map((f) => [f.id, f.name]));
  const buyers = new Map(live(data.buyers).map((b) => [b.id, b.name]));
  const ev: TimelineEvent[] = [];
  for (const v of onDay(live(data.gate), day)) if (ids.includes(v.mill_id)) ev.push({ id: v.id, table: 'gate_visits', millId: v.mill_id, at: v.arrived_at || v.created_at, kind: 'truck', mill: name.get(v.mill_id)!, plate: v.plate, who: farmers.get(v.farmer_id!) || '', pending: !!v._pending });
  for (const r of onDay(live(data.buys), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'paddy_purchases', millId: r.mill_id, at: r.created_at, kind: 'buy', mill: name.get(r.mill_id)!, kg: n(r.net_kg), who: farmers.get(r.farmer_id) || '', pending: !!r._pending });
  for (const r of onDay(live(data.runs), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'milling_runs', millId: r.mill_id, at: r.created_at, kind: 'mill', mill: name.get(r.mill_id)!, kg: n(r.rice_kg), yield: (n(r.rice_kg) / n(r.paddy_kg)) * 100, pending: !!r._pending });
  for (const r of onDay(live(data.sales), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'sales', millId: r.mill_id, at: r.created_at, kind: 'sell', mill: name.get(r.mill_id)!, kg: n(r.kg), item: r.item || 'rice', who: buyers.get(r.buyer_id) || '', pending: !!r._pending });
  return ev.sort((a, b) => (a.at < b.at ? -1 : 1));
}

/** Things that need a look, worst first. Each: { mill, level: 'bad' | 'warn', kind, ... }. */
export function alerts(data: OrgData, snaps: MillSnapshot[], tax: TaxMonth | null | undefined, now = Date.now()): Alert[] {
  const out: Alert[] = [];
  for (const s of snaps) {
    if (s.margin != null && s.margin < -60 && (s.running || s.paddyInKg > 0)) out.push({ id: `loss:${s.id}`, mill: s.id, millName: s.name, level: 'bad', kind: 'loss', perKg: -s.margin, paddy: s.terms.paddy, breakEven: s.breakEven });
    for (const m of s.machines) {
      if (m.state === 'due') out.push({ id: `mach:${m.id}:${m.since}`, mill: s.id, millName: s.name, level: 'bad', kind: 'service', machine: m.name, since: m.since, every: m.every });
      else if (m.state === 'soon') out.push({ id: `mach:${m.id}:${m.since}`, mill: s.id, millName: s.name, level: 'warn', kind: 'serviceSoon', machine: m.name, since: m.since, every: m.every });
    }
    if (s.stock.paddy < -0.05 || s.stock.rice < -0.05) out.push({ id: `stock:${s.id}`, mill: s.id, millName: s.name, level: 'warn', kind: 'negStock' });
  }
  for (const v of gateQueue(data, snaps.map((s) => s.id), now)) {
    if (v.waitMin >= 60) out.push({ id: `gate:${v.id}`, mill: v.mill_id, millName: snaps.find((s) => s.id === v.mill_id)?.name, level: 'warn', kind: 'truckWait', plate: v.plate, minutes: v.waitMin });
  }
  for (const o of orderRows(data, snaps.map((s) => s.id), now)) {
    if (o.done || o.daysLeft == null || o.daysLeft > 2) continue;
    out.push({ id: `order:${o.id}`, mill: o.mill_id, millName: snaps.find((s) => s.id === o.mill_id)?.name, level: o.daysLeft < 0 ? 'bad' : 'warn', kind: 'orderDue', buyerId: o.buyer_id, item: o.item, leftKg: o.leftKg, days: o.daysLeft });
  }
  for (const p of permitRows(data, snaps.map((s) => s.id), now)) {
    if (p.state !== 'gone' && p.state !== 'soon') continue;
    if (p.state === 'soon' && p.daysLeft! > 30) continue;
    out.push({ id: `permit:${p.id}`, mill: p.mill_id, millName: snaps.find((s) => s.id === p.mill_id)?.name, level: p.daysLeft! <= 7 ? 'bad' : 'warn', kind: 'permit', name: p.name, days: p.daysLeft, go: 'permits' });
  }
  if (tax?.yearly && tax.yearly.daysLeft >= 0 && tax.yearly.daysLeft <= 14) out.push({ id: `yearly:${tax.yearly.due}`, mill: null, level: tax.yearly.daysLeft <= 3 ? 'bad' : 'warn', kind: 'yearly', days: tax.yearly.daysLeft, due: tax.yearly.due, go: 'tax' });
  if (tax && tax.total > 0 && tax.daysLeft <= 5) out.push({ id: `tax:${tax.payBy}`, mill: null, level: tax.daysLeft <= 1 ? 'bad' : 'warn', kind: 'tax', days: tax.daysLeft, total: tax.total });
  const rank = { bad: 0, warn: 1 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Which roles may do what on screen. The database enforces the same rules. */
export const CAN = {
  money: ['owner', 'manager', 'accountant', 'viewer'],
  buy: ['owner', 'manager', 'clerk'],
  mill: ['owner', 'manager', 'operator'],
  sell: ['owner', 'manager'],
  service: ['owner', 'manager', 'operator'],
  hide: ['owner', 'manager'],
  settings: ['owner'],
  tax: ['owner', 'accountant'],
  permitsSee: ['owner', 'manager', 'accountant', 'viewer'],
  permitsAdd: ['owner', 'manager'],
  stock: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  adjust: ['owner', 'manager'],
  payFarmer: ['owner', 'manager'],
  payBuyer: ['owner', 'manager', 'accountant'],
  history: ['owner', 'manager', 'clerk', 'operator', 'accountant', 'viewer'],
  expensesSee: ['owner', 'manager', 'accountant', 'viewer'],
  expensesAdd: ['owner', 'manager', 'accountant'],
  advancesSee: ['owner', 'manager', 'clerk', 'accountant', 'viewer'],
  advancesAdd: ['owner', 'manager'],
  ordersSee: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  ordersAdd: ['owner', 'manager'],
  report: ['owner', 'manager', 'accountant', 'viewer'],
  approve: ['owner'],
  cashCount: ['owner', 'manager', 'accountant'],
  signals: ['owner', 'manager'],
  activity: ['owner'],
  photoSee: ['owner', 'manager', 'clerk', 'accountant', 'viewer'],
};
/** The roles a person holds for a mill, from their membership rows. */
export function rolesFor(memberships: Rows<Membership>, email: string, orgId: Id | null, millId: Id | null): Role[] {
  return live(memberships).filter((m) => m.org_id === orgId && m.email === email && (m.mill_id == null || m.mill_id === millId)).map((m) => m.role);
}
export const can = (roles: Role[], what: Can): boolean => roles.some((r) => CAN[what].includes(r));

// ------------------------------------------------------------ money owed and history

/**
 * Who is still owed money and who still owes it, oldest first.
 * farmers: purchases not yet paid to the farmer. buyers: sales the buyer has not paid yet.
 */
export function owed(data: OrgData, millIds: Id[], now = Date.now()): Owed {
  const today = dayKey(now);
  const pick = (all: Rows<Owing>, pending: Rows<Owing>): OwedList => {
    const seen = new Set<Id>();
    const rows: OwedRow[] = [];
    for (const r of [...(all || []), ...(pending || []).filter((x) => x._pending)]) {
      if (seen.has(r.id) || r.deleted_at || r.paid || !millIds.includes(r.mill_id)) continue;
      seen.add(r.id);
      // What is still to hand over: the total minus what was kept back for the farmer's advance.
      const payable = n(r.total_rp ?? Math.round(n(r.net_kg ?? r.kg) * n(r.price_per_kg))) - n(r.advance_rp);
      if (payable <= 0) continue;
      rows.push({ ...r, payable, days: Math.max(0, daysBetween(dk(r), today)) });
    }
    rows.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const total = rows.reduce((a, r) => a + r.payable, 0);
    return { rows, total };
  };
  return { farmers: pick(data.owedBuys, data.buys), buyers: pick(data.owedSales, data.sales) };
}

/** First and last day of a period: 'week' (7 days), 'month' (this month), 'lastMonth', '30' or '90' days. */
export function periodDays(period: PeriodKey, now = Date.now()): { from: string; to: string } {
  const today = dayKey(now);
  const [y, m] = today.split('-').map(Number);
  const pad = (x: number) => String(x).padStart(2, '0');
  if (period === 'month') return { from: `${y}-${pad(m)}-01`, to: today };
  if (period === 'lastMonth') {
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    return { from: `${py}-${pad(pm)}-01`, to: addDays(`${y}-${pad(m)}-01`, -1) };
  }
  const k = period === 'week' ? 7 : period === '90' ? 90 : 30;
  return { from: addDays(today, -(k - 1)), to: today };
}

/** Records of one kind in a period, newest first, with names filled in. kind: 'buys', 'runs' or 'sales'. */
export function historyRows(data: OrgData, kind: HistoryKind, millIds: Id[], from: string, to: string): HistoryRow[] {
  const farmers = new Map(live(data.farmers).map((f) => [f.id, f.name]));
  const buyers = new Map(live(data.buyers).map((b) => [b.id, b.name]));
  const mills = new Map((data.mills || []).map((m) => [m.id, m.name]));
  return inWindow(live(data[kind] as HistoryRecord[]).filter((r) => millIds.includes(r.mill_id)), from, to)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map((r) => ({
      ...r,
      day: dk(r),
      mill: mills.get(r.mill_id) || '',
      who: kind === 'sales' ? buyers.get(r.buyer_id!) || '' : farmers.get(r.farmer_id!) || '',
      total: kind === 'runs' ? null : n(r.total_rp ?? Math.round(n(r.net_kg ?? r.kg) * n(r.price_per_kg))),
      yield: kind === 'runs' ? (n(r.rice_kg) / n(r.paddy_kg)) * 100 : null,
    }));
}

/** Totals of a list of history rows. */
export function historyTotals(rows: HistoryRow[], kind: HistoryKind): HistoryTotals {
  const kg = rows.reduce((a, r) => a + n(kind === 'buys' ? r.net_kg : kind === 'runs' ? r.rice_kg : r.kg), 0);
  const paddy = kind === 'runs' ? rows.reduce((a, r) => a + n(r.paddy_kg), 0) : 0;
  return {
    count: rows.length,
    kg,
    rp: kind === 'runs' ? null : rows.reduce((a, r) => a + n(r.total), 0),
    yield: kind === 'runs' && paddy > 0 ? (kg / paddy) * 100 : null,
  };
}

// ------------------------------------------------------------ expenses, advances, orders, daily report

export const EXPENSE_KINDS: ExpenseKind[] = ['diesel', 'electricity', 'wages', 'repair', 'transport', 'other'];

/** Expenses of the `days` days up to `day`: total, per kind, and per kg of rice milled in that time. */
export function expenseSummary(data: OrgData, millIds: Id[], day: string, days = 30): ExpenseSummary {
  return memo(data, 'exp|' + day + '|' + days + '|' + millIds.join(','), () => expenseSummaryNow(data, millIds, day, days));
}
function expenseSummaryNow(data: OrgData, millIds: Id[], day: string, days: number): ExpenseSummary {
  const from = addDays(day, -(days - 1));
  const byKind = Object.fromEntries(EXPENSE_KINDS.map((k) => [k, 0])) as Record<ExpenseKind, number>;
  const rows: Expense[] = [];
  for (const r of live(data.expenses)) {
    const d = String(r.spent_on || '').slice(0, 10);
    if (!millIds.includes(r.mill_id) || d < from || d > day) continue;
    rows.push(r);
    if (!waiting(r)) byKind[r.kind in byKind ? r.kind : 'other'] += n(r.amount_rp);
  }
  rows.sort((a, b) => (a.spent_on === b.spent_on ? (a.created_at < b.created_at ? 1 : -1) : a.spent_on < b.spent_on ? 1 : -1));
  const total = rows.reduce((a, r) => a + (waiting(r) ? 0 : n(r.amount_rp)), 0);
  const riceKg = windowSum(data, millIds, day, days).riceKg;
  return { rows, total, byKind, riceKg, perKg: total > 0 && riceKg > 0 ? total / riceKg : null, from, to: day };
}

/**
 * What each farmer still owes on advances: the server's sum (all mills, all time), plus advances and
 * purchases still waiting on this phone. Map farmer_id -> { left, lastGiven }.
 */
const MEMO = new WeakMap<object, Map<string, any>>();
/** Remember a result per data object and key, so the same sum is not worked out twice per screen. */
function memo<T>(data: object, key: string, make: () => T): T {
  let m = MEMO.get(data);
  if (!m) MEMO.set(data, (m = new Map()));
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}

export function advanceLeft(data: OrgData): Map<Id, AdvanceLeft> {
  return memo(data, 'adv', () => advanceLeftNow(data));
}
function advanceLeftNow(data: OrgData): Map<Id, AdvanceLeft> {
  const out = new Map<Id, AdvanceLeft>();
  const get = (id: Id): AdvanceLeft => { let v = out.get(id); if (!v) out.set(id, (v = { left: 0, lastGiven: null })); return v; };
  for (const b of data.advBal || []) { const v = get(b.farmer_id); v.left += n(b.left_rp); v.lastGiven = b.last_given_on || null; }
  for (const a of live(data.advances)) if (a._pending && !waiting(a)) {
    const v = get(a.farmer_id);
    v.left += a.kind === 'repay' ? -n(a.amount_rp) : n(a.amount_rp);
    if (a.kind !== 'repay') v.lastGiven = String(a.given_on || dayKey(Date.now())).slice(0, 10);
  }
  for (const p of live(data.buys)) if (p._pending && n(p.advance_rp) > 0) get(p.farmer_id).left -= n(p.advance_rp);
  for (const v of out.values()) v.left = Math.max(0, v.left);
  return out;
}

/** Orders with what was delivered and what is left, open ones first (soonest due), then done ones. */
export function orderRows(data: OrgData, millIds: Id[], now = Date.now()): OrderRow[] {
  return memo(data, 'ord|' + dayKey(now) + '|' + millIds.join(','), () => orderRowsNow(data, millIds, now));
}
function orderRowsNow(data: OrgData, millIds: Id[], now: number): OrderRow[] {
  const today = dayKey(now);
  const del = new Map((data.orderStatus || []).map((x) => [x.order_id, n(x.delivered_kg)]));
  for (const s of live(data.sales)) if (s._pending && s.order_id) del.set(s.order_id, (del.get(s.order_id) || 0) + n(s.kg));
  const rows = live(data.orders).filter((o) => millIds.includes(o.mill_id)).map((o) => {
    const delivered = del.get(o.id) || 0;
    const leftKg = Math.max(0, n(o.kg) - delivered);
    const done = !!o.closed_at || leftKg <= 0.05;
    return { ...o, deliveredKg: delivered, leftKg, done, daysLeft: o.due_on ? daysBetween(today, String(o.due_on).slice(0, 10)) : null };
  });
  const key = (o: OrderRow): number[] => [o.done ? 1 : 0, o.done ? -Date.parse(o.created_at) : o.due_on ? daysBetween(today, String(o.due_on).slice(0, 10)) : 1e6];
  return rows.sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1]; });
}

/** Today's totals for the daily report, per mill and for all of them together. */
export function dayReport(data: OrgData, mills: Mill[], now = Date.now()): DayReport {
  const day = dayKey(now);
  const ids = mills.map((m) => m.id);
  const per = mills.map((m) => {
    const x = dayOf(data, m.id, day);
    const sales = onDay(inMill(data.sales, m.id), day);
    const other = sales.filter((r) => (r.item || 'rice') !== 'rice').reduce((a, r) => a + n(r.kg) * n(r.price_per_kg), 0);
    return {
      id: m.id, name: m.name,
      paddyKg: x.buyKg, paddyRp: x.buyRp, riceKg: x.riceKg, milledKg: x.paddyKg,
      yield: x.paddyKg > 0 ? (x.riceKg / x.paddyKg) * 100 : null,
      saleKg: x.saleKg, saleRp: x.saleRp + other, costRp: x.costRp,
      profit: dayProfit(data, m, day),
      stock: millStock(data, m.id),
    };
  });
  const sum = (k: 'paddyKg' | 'paddyRp' | 'riceKg' | 'saleRp' | 'costRp' | 'profit'): number => per.reduce((a, r) => a + (r[k] == null ? 0 : r[k]), 0);
  const o = owed(data, ids, now);
  return {
    day, per,
    total: { paddyKg: sum('paddyKg'), paddyRp: sum('paddyRp'), riceKg: sum('riceKg'), saleRp: sum('saleRp'), costRp: sum('costRp'), profit: per.some((r) => r.profit == null) ? null : sum('profit') },
    owedFarmers: o.farmers.total, owedBuyers: o.buyers.total,
    advancesLeft: [...advanceLeft(data).values()].reduce((a, v) => a + v.left, 0),
    ordersOpen: orderRows(data, ids, now).filter((r) => !r.done).length,
  };
}

// ------------------------------------------------------------ keeping the business honest

/** Does paying this purchase need the owner's yes first? */
export function needsPayOk(r: Partial<Purchase>, limit: number | null | undefined): boolean {
  if (!limit || r.paid || r.pay_ok_at) return false;
  return n(r.total_rp ?? n(r.net_kg) * n(r.price_per_kg)) - n(r.advance_rp) > limit;
}

/** What waits for the owner: advances, expenses and payments above the limit. */
export function approvals(data: OrgData, millIds: Id[], limit: number | null | undefined): Approvals {
  return memo(data, 'ok|' + limit + '|' + millIds.join(','), () => approvalsNow(data, millIds, limit));
}
function approvalsNow(data: OrgData, millIds: Id[], limit: number | null | undefined): Approvals {
  const inIds = (r: { mill_id: Id | null }) => millIds.includes(r.mill_id!);
  const adv = live(data.advances).filter((a) => waiting(a) && !a._pending && (a.mill_id == null || inIds(a)));
  const exp = live(data.expenses).filter((e) => waiting(e) && !e._pending && inIds(e));
  const seen = new Set<Id>();
  const pay = limit ? [...live(data.owedBuys || []), ...live(data.buys || [])]
    .filter((r) => { if (seen.has(r.id) || !inIds(r) || r._pending || !needsPayOk(r, limit)) return false; seen.add(r.id); return true; }) : [];
  const by = (a: Dated, b: Dated) => (a.created_at < b.created_at ? -1 : 1);
  return { adv: adv.sort(by), exp: exp.sort(by), pay: pay.sort(by), count: adv.length + exp.length + pay.length };
}

/** Each cash count with the difference from what should have been there, newest first. */
export function cashRows(data: OrgData, millIds: Id[]): CashRow[] {
  return memo(data, 'cash|' + millIds.join(','), () => live(data.cash).filter((c) => millIds.includes(c.mill_id))
    .map((c) => ({ ...c, diff: c.expected_rp == null ? null : n(c.counted_rp) - n(c.expected_rp) }))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)));
}

const CASH_SLACK = 10000; // differences under Rp10.000 (small change) are not raised
const hourJkt = (ts: string): number => new Date(Date.parse(ts) + 7 * 3600000).getUTCHours();

/**
 * Things that may be cheating or mistakes, worst first. Each:
 * { id, kind, level: 'bad' | 'warn', mill, at, by (user id), ...details }.
 * Worked out only from what this person may already read.
 */
export function signals(data: OrgData, mills: Mill[], now = Date.now()): Signal[] {
  return memo(data, 'sig|' + dayKey(now) + '|' + Math.floor(now / 600000) + '|' + mills.map((m) => m.id).join(','), () => signalsNow(data, mills, now));
}
function signalsNow(data: OrgData, mills: Mill[], now: number): Signal[] {
  const out: Signal[] = [];
  const ids = mills.map((m) => m.id);
  const week = now - 7 * 864e5, month = now - 30 * 864e5;
  const recent = (r: Dated) => Date.parse(r.created_at) >= week;
  // 1. cash short at the last count of each mill (two weeks)
  const seen = new Set<Id>();
  for (const c of cashRows(data, ids)) {
    if (seen.has(c.mill_id)) continue;
    seen.add(c.mill_id);
    if (c.diff != null && c.diff < -CASH_SLACK && Date.parse(c.created_at) >= now - 14 * 864e5) {
      out.push({ id: `cash:${c.id}`, kind: 'cashShort', level: 'bad', mill: c.mill_id, at: c.created_at, by: c.created_by, short: -c.diff, counted: n(c.counted_rp), expected: n(c.expected_rp) });
    }
  }
  for (const m of mills) {
    const stock = millStock(data, m.id);
    // 2. a recount came out short by more than 100 kg and 2% of what was there
    for (const a of live(data.adj).filter((x) => x.mill_id === m.id && n(x.kg) < 0 && Date.parse(x.created_at) >= month)) {
      const base = Math.max(0, (stock[a.item] || 0) - n(a.kg));
      if (-n(a.kg) >= 100 && -n(a.kg) >= base * 0.02) out.push({ id: `recount:${a.id}`, kind: 'recountShort', level: 'bad', mill: m.id, at: a.created_at, by: a.created_by, item: a.item, kg: -n(a.kg) });
    }
    // 3. rice per kg of paddy well under this mill's usual
    const runs = live(data.runs).filter((r) => r.mill_id === m.id && Date.parse(r.created_at) >= month && n(r.paddy_kg) > 0);
    if (runs.length >= 5) {
      const pk = runs.reduce((a, r) => a + n(r.paddy_kg), 0), rk = runs.reduce((a, r) => a + n(r.rice_kg), 0);
      const usual = (rk / pk) * 100;
      for (const r of runs.filter(recent)) {
        const y = (n(r.rice_kg) / n(r.paddy_kg)) * 100;
        if (y < usual - 3) out.push({ id: `yield:${r.id}`, kind: 'yieldDrop', level: 'bad', mill: m.id, at: r.created_at, by: r.created_by, yield: y, usual, lostKg: ((usual - y) / 100) * n(r.paddy_kg) });
      }
    }
    // 4. paddy bought well above this mill's usual price
    const buys = live(data.buys).filter((r) => r.mill_id === m.id && Date.parse(r.created_at) >= month);
    if (buys.length >= 5) {
      const kg = buys.reduce((a, r) => a + n(r.net_kg), 0);
      const usual = kg > 0 ? buys.reduce((a, r) => a + n(r.net_kg) * n(r.price_per_kg), 0) / kg : 0;
      for (const r of buys.filter(recent)) {
        if (usual > 0 && n(r.price_per_kg) > usual * 1.1) out.push({ id: `price:${r.id}`, kind: 'priceHigh', level: 'warn', mill: m.id, at: r.created_at, by: r.created_by, price: n(r.price_per_kg), usual, extraRp: (n(r.price_per_kg) - usual) * n(r.net_kg), farmerId: r.farmer_id });
      }
    }
    // 5. the same farmer, the same weight, the same day: maybe paid twice
    const key = new Map<string, Id>();
    for (const r of buys.filter(recent)) {
      const k = `${r.farmer_id}|${n(r.gross_kg)}|${dayKey(r.created_at)}`;
      if (key.has(k)) out.push({ id: `twice:${r.id}`, kind: 'twice', level: 'bad', mill: m.id, at: r.created_at, by: r.created_by, farmerId: r.farmer_id, kg: n(r.gross_kg), other: key.get(k) });
      else key.set(k, r.id);
    }
  }
  // 6. money records made at night (22:00 to 05:00), one alert per person per night
  const nights = new Map<string, Signal>();
  for (const [table, rows] of [['buys', data.buys], ['sales', data.sales], ['expenses', data.expenses], ['advances', data.advances]] as [string, Rows<Dated & Hideable & { mill_id: Id | null; created_by?: Id | null; _pending?: boolean }>][]) {
    for (const r of live(rows)) {
      if (r._pending || !recent(r) || (r.mill_id && !ids.includes(r.mill_id))) continue;
      const h = hourJkt(r.created_at);
      if (h >= 5 && h < 22) continue;
      const night = dayKey(Date.parse(r.created_at) - (h < 5 ? 864e5 : 0));
      const k = `${r.created_by}|${night}`;
      const v: Signal = nights.get(k) || { id: `night:${k}`, kind: 'night', level: 'warn', mill: r.mill_id || null, at: r.created_at, by: r.created_by, count: 0, tables: new Set() };
      v.count++; v.tables.add(table);
      if (r.created_at > v.at) v.at = r.created_at;
      nights.set(k, v);
    }
  }
  for (const v of nights.values()) out.push({ ...v, tables: [...v.tables] });
  // 7. one person hiding many records in a week (owners only: from the change history)
  const hides = new Map<Id | null, Signal>();
  for (const a of data.activity || []) {
    if (!(a.changed || []).includes('deleted_at') || Date.parse(a.at) < week) continue;
    const v: Signal = hides.get(a.user_id) || { id: `hides:${a.user_id}:${dayKey(now)}`, kind: 'manyHides', level: 'warn', mill: a.fields?.mill_id || null, at: a.at, by: a.user_id, count: 0 };
    v.count++;
    if (a.at > v.at) v.at = a.at;
    hides.set(a.user_id, v);
  }
  for (const v of hides.values()) if (v.count >= 3) out.push(v);
  const rank = { bad: 0, warn: 1 };
  return out.sort((a, b) => rank[a.level] - rank[b.level] || (a.at < b.at ? 1 : -1));
}

/** user id -> a short name (the part of their email before the @). */
export function peopleNames(data: OrgData): Map<Id, string> {
  return memo(data, 'people', () => new Map((data.people || []).concat((data.activity || []).map((a) => ({ user_id: a.user_id, email: a.email }) as Person))
    .filter((p) => p.user_id && p.email).map((p) => [p.user_id, p.email.split('@')[0]])));
}
