// The demo only: what a record does to stock, advances, orders and cash, worked out the way the database would (see db/).
import type { Id, Item, OrgData } from './types';

export type Row = Record<string, any>;
export const n = (v: unknown): number => Number(v) || 0;

function stockMove(d: OrgData, millId: Id, item: Item, kg: number): void {
  let r = (d.stock || []).find((x) => x.mill_id === millId && x.item === item);
  if (!r) { r = { mill_id: millId, item, kg: 0 }; (d.stock ||= []).push(r); }
  r.kg = n(r.kg) + kg;
}
function advMove(d: OrgData, orgId: Id, farmerId: Id, amt: number, givenOn?: string): void {
  let r = (d.advBal || []).find((x) => x.farmer_id === farmerId);
  if (!r) { r = { farmer_id: farmerId, org_id: orgId, left_rp: 0, last_given_on: null }; (d.advBal ||= []).push(r); }
  r.left_rp = n(r.left_rp) + amt;
  if (givenOn && amt > 0) r.last_given_on = givenOn;
}
/** What a record does to stock, advances and orders: sign +1 when added, -1 when hidden. */
export function effects(d: OrgData, table: string, r: Row, sign: 1 | -1): void {
  if (table === 'paddy_purchases') {
    stockMove(d, r.mill_id, 'paddy', sign * n(r.net_kg));
    if (n(r.advance_rp)) advMove(d, d.orgId, r.farmer_id, -sign * n(r.advance_rp));
  } else if (table === 'milling_runs') {
    stockMove(d, r.mill_id, 'paddy', -sign * n(r.paddy_kg));
    for (const [k, c] of [['rice', 'rice_kg'], ['broken', 'broken_kg'], ['bran', 'bran_kg'], ['husk', 'husk_kg']] as [Item, string][]) stockMove(d, r.mill_id, k, sign * n(r[c]));
  } else if (table === 'sales') {
    stockMove(d, r.mill_id, r.item || 'rice', -sign * n(r.kg));
    // sales per month (Jakarta time), for the tax sums
    const month = new Date(Date.parse(r.created_at) + 7 * 3600000).toISOString().slice(0, 7);
    let t = (d.turnover || []).find((x) => x.month === month);
    if (!t) { t = { month, total_rp: 0, other_rp: 0 }; (d.turnover ||= []).push(t); d.turnover.sort((a, b) => (a.month < b.month ? -1 : 1)); }
    t.total_rp = n(t.total_rp) + sign * n(r.total_rp);
    if (r.item === 'bran' || r.item === 'husk') t.other_rp = n(t.other_rp) + sign * n(r.total_rp);
    if (r.order_id) {
      let o = (d.orderStatus || []).find((x) => x.order_id === r.order_id);
      if (!o) { o = { order_id: r.order_id, mill_id: r.mill_id, delivered_kg: 0 }; (d.orderStatus ||= []).push(o); }
      o.delivered_kg = n(o.delivered_kg) + sign * n(r.kg);
    }
  } else if (table === 'stock_adjustments') {
    stockMove(d, r.mill_id, r.item, sign * n(r.kg));
  } else if (table === 'advances' && (r.kind === 'repay' || r.approved_at)) {
    advMove(d, r.org_id, r.farmer_id, sign * (r.kind === 'repay' ? -n(r.amount_rp) : n(r.amount_rp)), r.given_on);
  }
}
/** Only cash goes through the cash box, not a bank transfer. */
const inCash = (r: Row) => (r.paid_how ?? r.how ?? 'cash') === 'cash';
export function cashExpected(d: OrgData, row: Row, now: string): Row {
  const last = (d.cash || []).filter((c) => c.mill_id === row.mill_id && !c.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  if (!last) return { expected_rp: null, since: null, parts: null };
  const since = last.created_at, after = (t: string | null | undefined) => t && t > since && t <= now;
  const m = <T extends { mill_id: Id | null }>(rows: T[] | undefined): T[] => (rows || []).filter((r) => r.mill_id === row.mill_id && !(r as Row).deleted_at && inCash(r));
  const sales = m(d.sales).filter((r) => r.paid && after(r.paid_at)).reduce((a, r) => a + n(r.total_rp), 0);
  const paddy = m(d.buys).filter((r) => r.paid && after(r.paid_at)).reduce((a, r) => a + n(r.total_rp) - n(r.advance_rp), 0);
  const expenses = m(d.expenses).filter((r) => after(r.approved_at)).reduce((a, r) => a + n(r.amount_rp), 0);
  const adv = m(d.advances).filter((r) => after(r.approved_at));
  const advances = adv.filter((r) => r.kind === 'give').reduce((a, r) => a + n(r.amount_rp), 0);
  const repaid = adv.filter((r) => r.kind === 'repay').reduce((a, r) => a + n(r.amount_rp), 0);
  const parts = { opening: n(last.counted_rp), sales, repaid, paddy, expenses, advances };
  return { since, parts, expected_rp: parts.opening + sales + repaid - paddy - expenses - advances };
}
