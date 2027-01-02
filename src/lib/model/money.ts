// Money: who still owes what, expenses, advances to farmers, and cash counts.
import type { CashCount, Debt, Expense, ExpenseKind, Id, OrgData, Purchase, Sale } from '../types';
import { waiting } from './approvals.ts';
import { live, memo, n, type Rows } from './basics.ts';
import { dk, windowSum } from './daily.ts';
import { addDays, dayKey, daysBetween } from './time.ts';

type Owing = Partial<Purchase> & Partial<Sale> & { id: Id; mill_id: Id; created_at: string; price_per_kg: number; /** A bill from before the app. */ old?: true; note?: string | null };
export type OwedRow = Owing & { payable: number; days: number };
export interface OwedList { rows: OwedRow[]; total: number }
export interface Owed { farmers: OwedList; buyers: OwedList }

export interface ExpenseSummary {
  rows: Expense[]; total: number; byKind: Record<ExpenseKind, number>; riceKg: number; perKg: number | null; from: string; to: string;
}
export interface AdvanceLeft { left: number; lastGiven: string | null }
export type CashRow = CashCount & { diff: number | null };

/**
 * Who is still owed money and who still owes it, oldest first.
 * farmers: purchases not yet paid to the farmer. buyers: sales the buyer has not paid yet. Both with the bills from before the app.
 */
export function owed(data: OrgData, millIds: Id[], now = Date.now()): Owed {
  const today = dayKey(now);
  const old = (who: 'farmer_id' | 'buyer_id') => live(data.debts).filter((d) => d[who]).map((d: Debt): Owing => ({
    id: d.id, mill_id: d.mill_id, [who]: d[who], old: true, note: d.note, total_rp: n(d.amount_rp), price_per_kg: 0, paid: d.paid, created_at: `${String(d.since_on).slice(0, 10)}T05:00:00Z`, _pending: d._pending,
  }));
  const pick = (all: Rows<Owing>, pending: Rows<Owing>, bills: Owing[]): OwedList => {
    const seen = new Set<Id>();
    const rows: OwedRow[] = [];
    for (const r of [...bills, ...(all || []), ...(pending || []).filter((x) => x._pending)]) {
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
  return { farmers: pick(data.owedBuys, data.buys, old('farmer_id')), buyers: pick(data.owedSales, data.sales, old('buyer_id')) };
}

export const EXPENSE_KINDS: ExpenseKind[] = ['diesel', 'electricity', 'wages', 'repair', 'transport', 'other'];

/** Expenses of the `days` days up to `day`: total, per kind, and per kg of rice milled in that time, also for others. */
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
  const made = windowSum(data, millIds, day, days), riceKg = made.riceKg + made.tollRiceKg;
  return { rows, total, byKind, riceKg, perKg: total > 0 && riceKg > 0 ? total / riceKg : null, from, to: day };
}

/**
 * What each farmer still owes on advances: the server's sum (all mills, all time), plus advances and
 * purchases still waiting on this phone. Map farmer_id -> { left, lastGiven }.
 */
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

/** Each cash count with the difference from what should have been there, newest first. */
export function cashRows(data: OrgData, millIds: Id[]): CashRow[] {
  return memo(data, 'cash|' + millIds.join(','), () => live(data.cash).filter((c) => millIds.includes(c.mill_id))
    .map((c) => ({ ...c, diff: c.expected_rp == null ? null : n(c.counted_rp) - n(c.expected_rp) }))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)));
}
