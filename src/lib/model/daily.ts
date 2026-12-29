// Picks records by mill and day, and adds them up per day. Only for the files in this folder: model.ts does not pass this on.
import type { DayTotals, Id, OrgData } from '../types';
import { waiting } from './approvals.ts';
import { live, n, type Dated, type Hideable, type Rows } from './basics.ts';
import { addDays, dayKey } from './time.ts';

/** How many days of records a phone keeps: enough for two months of profit, plus the 30 days that each of those days looks back on. */
export const KEEP_DAYS = 90;

export const inMill = <T extends Hideable & { mill_id?: Id | null }>(rows: Rows<T>, id: Id): T[] => live(rows).filter((r) => r.mill_id === id);
// Each record's day is worked out once and remembered.
const DAYS = new WeakMap<object, string>();
export const dk = (r: Dated): string => { let v = DAYS.get(r); if (v === undefined) { v = dayKey(r.created_at); DAYS.set(r, v); } return v; };
export const onDay = <T extends Dated>(rows: T[], day: string): T[] => rows.filter((r) => dk(r) === day);
export const inWindow = <T extends Dated>(rows: T[], from: string, to: string): T[] => rows.filter((r) => { const d = dk(r); return d >= from && d <= to; });

// Daily totals per mill, added up once for each set of records: mill -> day -> totals.
const BUCKETS = new WeakMap<object, Map<Id, Map<string, DayTotals>>>();
const emptyDay = (): DayTotals => ({ buyKg: 0, buyRp: 0, paddyKg: 0, riceKg: 0, saleKg: 0, saleRp: 0, otherRp: 0, costRp: 0 });
const FIELDS = Object.keys(emptyDay()) as (keyof DayTotals)[];
function buckets(data: OrgData): Map<Id, Map<string, DayTotals>> {
  let b = BUCKETS.get(data);
  if (b) return b;
  b = new Map();
  const daysOf = (mill: Id) => { let m = b.get(mill); if (!m) b.set(mill, (m = new Map())); return m; };
  const at = (r: Dated & { mill_id: Id }, day?: string): DayTotals => {
    const m = daysOf(r.mill_id), d = day || dk(r);
    let x = m.get(d);
    if (!x) m.set(d, (x = emptyDay()));
    return x;
  };
  for (const r of live(data.buys)) { const x = at(r); x.buyKg += n(r.net_kg); x.buyRp += n(r.net_kg) * n(r.price_per_kg); }
  for (const r of live(data.runs)) { const x = at(r); x.paddyKg += n(r.paddy_kg); x.riceKg += n(r.rice_kg); }
  for (const r of live(data.sales)) {
    const x = at(r), rp = n(r.kg) * n(r.price_per_kg);
    if ((r.item || 'rice') === 'rice') { x.saleKg += n(r.kg); x.saleRp += rp; } else x.otherRp += rp;
  }
  for (const r of live(data.expenses)) if (r.spent_on && !waiting(r)) at(r, String(r.spent_on).slice(0, 10)).costRp += n(r.amount_rp);
  // Days from before the records on this phone: the server's totals take their place.
  const first = addDays(dayKey(data.at ?? Date.now()), 1 - KEEP_DAYS);
  for (const { mill_id, day, ...totals } of data.older ?? []) if (day < first) daysOf(mill_id).set(day, { ...emptyDay(), ...totals });
  BUCKETS.set(data, b);
  return b;
}
const NONE = emptyDay();
export const dayOf = (data: OrgData, millId: Id, day: string): DayTotals => buckets(data).get(millId)?.get(day) || NONE;
/** Totals for the `days` days ending on `day`. */
export function windowSum(data: OrgData, millIds: Id[], day: string, days: number): DayTotals {
  const s = emptyDay();
  for (let k = 0; k < days; k++) {
    const d = addDays(day, -k);
    for (const id of millIds) { const x = dayOf(data, id, d); if (x !== NONE) for (const f of FIELDS) s[f] += x[f]; }
  }
  return s;
}
