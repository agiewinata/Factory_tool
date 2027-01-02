// The demo only: what a record does to stock, advances, orders and cash, worked out the way the database would (see db/).
import { kilos, tollResult, TOLL_ITEMS } from './model/toll.ts';
import type { Id, Item, OrgData, TollRun } from './types';

export type Row = Record<string, any>;
export const n = (v: unknown): number => Number(v) || 0;

function stockMove(d: OrgData, millId: Id, item: Item, kg: number): void {
  let r = d.stock.find((x) => x.mill_id === millId && x.item === item);
  if (!r) d.stock.push(r = { mill_id: millId, item, kg: 0 });
  r.kg = n(r.kg) + kg;
}
function advMove(d: OrgData, { mill_id, farmer_id }: Row, amt: number, givenOn?: string): void {
  let r = d.advBal.find((x) => x.farmer_id === farmer_id);
  if (!r) d.advBal.push(r = { farmer_id, mill_id, left_rp: 0, last_given_on: null });
  r.left_rp = n(r.left_rp) + amt;
  if (givenOn && amt > 0) r.last_given_on = givenOn;
}
/** What was agreed for a lot of somebody else's paddy. */
const dealOf = (d: OrgData, lot: Id) => { const id = d.tollLots.find((l) => l.id === lot)?.terms_id; return d.tollTerms.find((t) => t.id === id); };
/** What a record does to stock, advances and orders: sign +1 when added, -1 when hidden. */
export function effects(d: OrgData, table: string, r: Row, sign: 1 | -1): void {
  if (table === 'paddy_purchases') {
    stockMove(d, r.mill_id, 'paddy', sign * n(r.net_kg));
    if (n(r.advance_rp)) advMove(d, r, -sign * n(r.advance_rp));
  } else if (table === 'milling_runs') {
    stockMove(d, r.mill_id, 'paddy', -sign * n(r.paddy_kg));
    for (const [k, c] of [['rice', 'rice_kg'], ['broken', 'broken_kg'], ['bran', 'bran_kg'], ['husk', 'husk_kg']] as [Item, string][]) stockMove(d, r.mill_id, k, sign * n(r[c]));
  } else if (table === 'sales') {
    stockMove(d, r.mill_id, r.item || 'rice', -sign * n(r.kg));
    if (r.order_id) {
      let o = d.orderStatus.find((x) => x.order_id === r.order_id);
      if (!o) d.orderStatus.push(o = { order_id: r.order_id, mill_id: r.mill_id, delivered_kg: 0 });
      o.delivered_kg = n(o.delivered_kg) + sign * n(r.kg);
    }
  } else if (table === 'toll_runs') {
    const deal = dealOf(d, r.lot_id), kept = tollResult(r as TollRun, deal)?.keptKg ?? 0;
    stockMove(d, r.mill_id, 'rice', sign * kept);
    if (deal?.extras === 'mill') for (const k of ['broken', 'bran', 'husk'] as const) stockMove(d, r.mill_id, k, sign * n(r[`${k}_kg`]));
  } else if (table === 'stock_adjustments') {
    stockMove(d, r.mill_id, r.item, sign * n(r.kg));
  } else if (table === 'advances' && (r.kind === 'repay' || r.approved_at)) {
    advMove(d, r, sign * (r.kind === 'repay' ? -n(r.amount_rp) : n(r.amount_rp)), r.given_on);
  }
}
/** Only cash goes through the cash box, not a bank transfer. */
const inCash = (r: Row) => (r.paid_how ?? r.how ?? 'cash') === 'cash';
export function cashExpected(d: OrgData, row: Row, now: string): Row {
  const last = (d.cash || []).filter((c) => c.mill_id === row.mill_id && !c.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  if (!last) return { expected_rp: null, since: null, parts: null };
  const since = last.created_at, after = (t: string | null | undefined) => t && t > since && t <= now;
  const m = <T extends { mill_id: Id | null }>(rows: T[] | undefined): T[] => (rows || []).filter((r) => r.mill_id === row.mill_id && !(r as Row).deleted_at && inCash(r));
  const sum = (rows: Row[], amount = (r: Row) => n(r.amount_rp)) => rows.reduce((a, r) => a + amount(r), 0), paid = (rows: Row[]) => rows.filter((r) => r.paid && after(r.paid_at));
  const adv = m(d.advances).filter((r) => after(r.approved_at)), old = paid(m(d.debts));
  const into = { opening: n(last.counted_rp), sales: sum(paid(m(d.sales)), (r) => n(r.total_rp)), repaid: sum(adv.filter((r) => r.kind === 'repay')), toll: sum(m(d.tollFees).filter((r) => after(r.paid_at))), oldIn: sum(old.filter((r) => r.buyer_id)) };
  const out = { paddy: sum(paid(m(d.buys)), (r) => n(r.total_rp) - n(r.advance_rp)), expenses: sum(m(d.expenses).filter((r) => after(r.approved_at))), advances: sum(adv.filter((r) => r.kind === 'give')), oldOut: sum(old.filter((r) => r.farmer_id)) };
  const all = (parts: Record<string, number>) => Object.values(parts).reduce((a, x) => a + x, 0);
  return { since, parts: { ...into, ...out }, expected_rp: all(into) - all(out) };
}

// ------------------------------------------------------------ jasa giling, quality sheets and credit

/** The next number of the day: T261228-3. */
export function nextCode(rows: Row[], letter: string, mill: Id, day: string): string {
  const start = `${letter}${day.replaceAll('-', '').slice(2)}-`;
  return start + (1 + Math.max(0, ...rows.filter((r) => r.mill_id === mill && r.code?.startsWith(start)).map((r) => n(r.code.slice(start.length)))));
}
/** A lot is settled by itself when everything is milled, handed back and paid. */
export function settleLot(d: OrgData, id: Id | null, at: string) {
  const lot = d.tollLots.find((l) => l.id === id), deal = id && dealOf(d, id);
  if (!lot || !deal) return;
  const of = <T extends { lot_id: Id | null; deleted_at?: string | null }>(rows: T[]) => rows.filter((r) => r.lot_id === id && !r.deleted_at);
  const runs = of(d.tollRuns), sum = (rows: object[], key: string) => rows.reduce((a: number, r) => a + n((r as Row)[key]), 0);
  const left: Record<Item, number> = { paddy: n(lot.paddy_kg) - sum(runs, 'paddy_kg') - of(d.drying).reduce((a, r) => a + (r.done_at ? n(r.wet_kg) - n(r.dry_kg) : 0), 0), rice: 0, broken: 0, bran: 0, husk: 0 };
  for (const r of runs) left.rice += tollResult(r, deal)!.dueKg;
  if (deal.extras === 'owner') for (const k of ['broken', 'bran', 'husk'] as const) left[k] = sum(runs, `${k}_kg`);
  for (const o of of(d.tollOuts)) left[o.item] -= n(o.kg);
  const fee = runs.reduce((a, r) => a + tollResult(r, deal)!.feeRp, 0) - sum(of(d.tollFees), 'amount_rp');
  const settled = runs.length > 0 && fee <= 0 && TOLL_ITEMS.every((k) => kilos(left[k]) <= 0);
  lot.settled_at = settled ? lot.settled_at ?? at : null;
}
/** The last day to pay, and whether a buyer goes over their limit with this sale. */
export function credit(d: OrgData, r: Row, day: string): Row {
  const buyer = d.buyers.find((b) => b.id === r.buyer_id), open = (rows: Row[], amount: string) => rows.filter((x) => x.buyer_id === r.buyer_id && !x.paid && !x.deleted_at).reduce((a, x) => a + n(x[amount]), 0);
  if (r.paid || !buyer) return { due_on: null, over_limit: false };
  const due = buyer.pay_days == null ? null : new Date(Date.parse(`${day}T12:00:00Z`) + buyer.pay_days * 86400000).toISOString().slice(0, 10);
  return { due_on: due, over_limit: buyer.limit_rp != null && open(d.sales, 'total_rp') + open(d.debts, 'amount_rp') + n(r.total_rp) > n(buyer.limit_rp) };
}
