// Money: who still owes what, expenses, advances to farmers, and cash counts.
import type { CashCount, CashPart, Expense, ExpenseKind, How, Id, OrgData, Payment, Purchase, Sale } from '../types';
import { waiting } from './approvals.ts';
import { live, memo, n, type Rows } from './basics.ts';
import { dk, windowSum } from './daily.ts';
import { addDays, dayKey, daysBetween } from './time.ts';

type Owing = Partial<Purchase> & Partial<Sale> & { id: Id; mill_id: Id; created_at: string; price_per_kg: number };
/** `payable` is what is still to be paid, `got` what was already paid in parts. */
export type OwedRow = Owing & { payable: number; got: number; days: number };
export interface OwedList { rows: OwedRow[]; total: number }
export interface Owed { farmers: OwedList; buyers: OwedList }

export interface ExpenseSummary {
  rows: Expense[]; total: number; byKind: Record<ExpenseKind, number>; riceKg: number; perKg: number | null; from: string; to: string;
}
export interface AdvanceLeft { left: number; lastGiven: string | null }
export type CashRow = CashCount & { diff: number | null };

/** What was already paid of each purchase or sale, in parts, oldest first. */
export function partsOf(data: OrgData): Map<Id, { total: number; list: Payment[] }> {
  return memo(data, 'parts', () => {
    const out = new Map<Id, { total: number; list: Payment[] }>();
    for (const p of live(data.payments).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
      const id = (p.purchase_id || p.sale_id)!, of = out.get(id) ?? { total: 0, list: [] };
      out.set(id, { total: of.total + n(p.amount_rp), list: [...of.list, p] });
    }
    return out;
  });
}
/** What is needed of a purchase or sale to know what it costs and what was paid. */
type Payable = Pick<Partial<Purchase> & Partial<Sale>, 'total_rp' | 'net_kg' | 'kg' | 'price_per_kg' | 'advance_rp' | 'paid' | 'paid_how' | 'paid_at'>;
/** What a purchase or sale costs, without the part kept back for the farmer's advance. */
export const dueOf = (r: Payable): number => n(r.total_rp ?? Math.round(n(r.net_kg ?? r.kg) * n(r.price_per_kg))) - n(r.advance_rp);

/** One time that money was paid for a purchase or sale. The last one, which made it paid in full, has no `part`. */
export interface Paid { amount: number; how: How; at: string; part?: Payment }
/** Everything that was paid of a purchase or sale, oldest first: the parts, and what was left when it was marked as paid. */
export function paymentsOf(data: OrgData, r: Payable & { id: Id; created_at: string }): Paid[] {
  const parts = partsOf(data).get(r.id), before = (parts?.list ?? []).map((part): Paid => ({ amount: n(part.amount_rp), how: part.how, at: part.created_at, part }));
  return r.paid ? [...before, { amount: dueOf(r) - (parts?.total ?? 0), how: r.paid_how ?? 'cash', at: r.paid_at ?? r.created_at }] : before;
}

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
      const got = partsOf(data).get(r.id)?.total ?? 0, payable = dueOf(r) - got;
      if (payable <= 0) continue;
      rows.push({ ...r, payable, got, days: Math.max(0, daysBetween(dk(r), today)) });
    }
    rows.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const total = rows.reduce((a, r) => a + r.payable, 0);
    return { rows, total };
  };
  return { farmers: pick(data.owedBuys, data.buys), buyers: pick(data.owedSales, data.sales) };
}

/** The same list per person: how much, over how many receipts, and how many days the oldest one waits. The longest waiting first. */
export function owedPeople({ rows }: OwedList): { id: Id; total: number; count: number; days: number }[] {
  const people = new Map<Id, { id: Id; total: number; count: number; days: number }>();
  for (const r of rows) {
    const id = (r.farmer_id ?? r.buyer_id)!, p = people.get(id) ?? { id, total: 0, count: 0, days: 0 };
    people.set(id, { id, total: p.total + r.payable, count: p.count + 1, days: Math.max(p.days, r.days) });
  }
  return [...people.values()].sort((a, b) => b.days - a.days || b.total - a.total);
}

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

/** What came into the cash box of a mill and went out since its last count; null when it was never counted. Only cash counts. */
export function cashSince(data: OrgData, millId: Id, now: string): { since: string; parts: Record<CashPart, number>; expected: number } | null {
  const last = live(data.cash).filter((c) => c.mill_id === millId).reduce<CashCount | null>((a, c) => (!a || c.created_at > a.created_at ? c : a), null);
  if (!last) return null;
  const paidOf = new Map<Id, number>();
  for (const p of live(data.payments)) { const id = (p.purchase_id || p.sale_id)!; paidOf.set(id, (paidOf.get(id) ?? 0) + n(p.amount_rp)); }
  type Row = { mill_id: Id | null; deleted_at?: string | null };
  /** Adds up the cash rows of this mill whose time is after the last count. */
  const add = <T extends Row>(rows: Rows<T>, at: (r: T) => string | null | undefined, amount: (r: T) => number) =>
    live(rows).filter((r) => r.mill_id === millId && (at(r) ?? '') > last.created_at && at(r)! <= now).reduce((a, r) => a + amount(r), 0);
  const cash = (r: { how?: How | null }) => (r.how ?? 'cash') === 'cash';
  const rest = (r: Purchase | Sale) => (r.paid && (r.paid_how ?? 'cash') === 'cash' ? dueOf(r) - (paidOf.get(r.id) ?? 0) : 0); // "paid" stands for the last part
  const part = (key: 'sale_id' | 'purchase_id') => add(data.payments, (r) => r.created_at, (r) => (r[key] && cash(r) ? n(r.amount_rp) : 0));
  const lent = (kind: 'give' | 'repay') => add(data.advances, (r) => r.approved_at, (r) => (r.kind === kind && cash(r) ? n(r.amount_rp) : 0));
  const parts = {
    opening: n(last.counted_rp), sales: add(data.sales, (r) => r.paid_at, rest) + part('sale_id'), repaid: lent('repay'),
    paddy: add(data.buys, (r) => r.paid_at, rest) + part('purchase_id'), expenses: add(data.expenses, (r) => r.approved_at, (r) => (cash(r) ? n(r.amount_rp) : 0)), advances: lent('give'),
  };
  return { since: last.created_at, parts, expected: parts.opening + parts.sales + parts.repaid - parts.paddy - parts.expenses - parts.advances };
}

/** Each cash count with the difference from what should have been there, newest first. */
export function cashRows(data: OrgData, millIds: Id[]): CashRow[] {
  return memo(data, 'cash|' + millIds.join(','), () => live(data.cash).filter((c) => millIds.includes(c.mill_id))
    .map((c) => ({ ...c, diff: c.expected_rp == null ? null : n(c.counted_rp) - n(c.expected_rp) }))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)));
}
