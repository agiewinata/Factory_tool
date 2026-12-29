// Picks records by mill and day, and adds them up per day. Only for the files in this folder: model.ts does not pass this on.
import type { Id, OrgData } from '../types';
import { waiting } from './approvals.ts';
import { live, n, type Dated, type Hideable, type Rows } from './basics.ts';
import { addDays, dayKey } from './time.ts';

interface DayTotals { buyKg: number; buyRp: number; paddyKg: number; riceKg: number; saleKg: number; saleRp: number; costRp: number }

export const inMill = <T extends Hideable & { mill_id?: Id | null }>(rows: Rows<T>, id: Id): T[] => live(rows).filter((r) => r.mill_id === id);
// Each record's day is worked out once and remembered.
const DAYS = new WeakMap<object, string>();
export const dk = (r: Dated): string => { let v = DAYS.get(r); if (v === undefined) { v = dayKey(r.created_at); DAYS.set(r, v); } return v; };
export const onDay = <T extends Dated>(rows: T[], day: string): T[] => rows.filter((r) => dk(r) === day);
export const inWindow = <T extends Dated>(rows: T[], from: string, to: string): T[] => rows.filter((r) => { const d = dk(r); return d >= from && d <= to; });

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
export const dayOf = (data: OrgData, millId: Id, day: string): DayTotals => buckets(data).get(millId)?.get(day) || NONE;
/** Totals for the `days` days ending on `day`. */
export function windowSum(data: OrgData, millIds: Id[], day: string, days: number): DayTotals {
  const s = emptyDay();
  for (let k = 0; k < days; k++) {
    const d = addDays(day, -k);
    for (const id of millIds) { const x = dayOf(data, id, d); for (const f in s) s[f as keyof DayTotals] += x[f as keyof DayTotals]; }
  }
  return s;
}
