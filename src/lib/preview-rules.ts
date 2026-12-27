// The demo only: what a record does to stock, advances, orders and cash, worked out the way the database would (see db/).
import { problem } from './api';
import { dueOf } from './model';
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
const refuse = (message: string): never => { throw problem(400, { code: 'P0001', message }); };
/** Added up afresh every time: the demo changes its lists in place. */
const partsTotal = (d: OrgData, id: Id) => (d.payments || []).filter((p) => !p.deleted_at && (p.purchase_id || p.sale_id) === id).reduce((a, p) => a + n(p.amount_rp), 0);
/** A part payment is less than what is left. */
export function checkPart(d: OrgData, row: Row): Row {
  const r = [...d.buys, ...d.sales].find((x) => x.id === (row.purchase_id || row.sale_id));
  if (!r || r.paid) return refuse('Nota ini sudah lunas.');
  if (!(n(row.amount_rp) > 0 && n(row.amount_rp) < dueOf(r) - partsTotal(d, r.id))) return refuse('Jumlahnya harus kurang dari sisanya. Kalau sudah dibayar semua, tandai lunas.');
  return { how: row.how || 'cash' };
}
/** A record that was partly paid cannot disappear while its payments stay behind. */
export const mayHide = (d: OrgData, r: Row) => { if (partsTotal(d, r.id)) refuse('Catatan ini sudah dibayar sebagian. Hapus pembayarannya dulu.'); };

/** What should be in the cash box. Only cash counts, and "paid" stands for the last part of a record that was paid in parts. */
export function cashExpected(d: OrgData, row: Row, now: string): Row {
  const last = (d.cash || []).filter((c) => c.mill_id === row.mill_id && !c.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  if (!last) return { expected_rp: null, since: null, parts: null };
  const since = last.created_at, after = (t: string | null | undefined) => t && t > since && t <= now;
  const cash = (rows: Row[] | undefined): Row[] => (rows || []).filter((r) => r.mill_id === row.mill_id && !r.deleted_at && (r.paid_how || r.how || 'cash') === 'cash');
  const add = (rows: Row[], amount: (r: Row) => number) => rows.reduce((a, r) => a + amount(r), 0);
  const paidRest = (rows: Row[] | undefined) => add(cash(rows).filter((r) => r.paid && after(r.paid_at)), (r) => dueOf(r) - partsTotal(d, r.id));
  const rp = (r: Row) => n(r.amount_rp);
  const pieces = cash(d.payments).filter((r) => after(r.created_at)), adv = cash(d.advances).filter((r) => after(r.approved_at));
  const parts = {
    opening: n(last.counted_rp),
    sales: paidRest(d.sales) + add(pieces.filter((r) => r.sale_id), rp),
    repaid: add(adv.filter((r) => r.kind === 'repay'), rp),
    paddy: paidRest(d.buys) + add(pieces.filter((r) => r.purchase_id), rp),
    expenses: add(cash(d.expenses).filter((r) => after(r.approved_at)), rp),
    advances: add(adv.filter((r) => r.kind === 'give'), rp),
  };
  return { since, parts, expected_rp: parts.opening + parts.sales + parts.repaid - parts.paddy - parts.expenses - parts.advances };
}
