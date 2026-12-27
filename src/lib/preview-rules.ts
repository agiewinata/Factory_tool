// The demo only: what a record does to stock, advances, orders and cash, worked out the way the database would (see db/).
import { problem } from './api';
import { cashSince, dueOf } from './model';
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
/** What the owner said no to is not paid, also not by the owner: first a yes. */
export const mayPay = (r: Row) => { if (r.pay_no_why) throw problem(403, { code: '42501', message: 'Pemilik bilang jangan dibayar dulu.', hint: 'said_no' }); };
/** Added up afresh every time: the demo changes its lists in place. */
const partsTotal = (d: OrgData, id: Id) => (d.payments || []).filter((p) => !p.deleted_at && (p.purchase_id || p.sale_id) === id).reduce((a, p) => a + n(p.amount_rp), 0);
/** A part payment is less than what is left. */
export function checkPart(d: OrgData, row: Row): Row {
  const r = [...d.buys, ...d.sales].find((x) => x.id === (row.purchase_id || row.sale_id));
  if (!r || r.paid) return refuse('Nota ini sudah lunas.');
  mayPay(r);
  if (!(n(row.amount_rp) > 0 && n(row.amount_rp) < dueOf(r) - partsTotal(d, r.id))) return refuse('Jumlahnya harus kurang dari sisanya. Kalau sudah dibayar semua, tandai lunas.');
  return { how: row.how || 'cash' };
}
/** A record that was partly paid cannot disappear while its payments stay behind. */
export const mayHide = (d: OrgData, r: Row) => { if (partsTotal(d, r.id)) refuse('Catatan ini sudah dibayar sebagian. Hapus pembayarannya dulu.'); };

/** A record that is brought back, or written down again, follows the same rules as in db/13_corrections.sql. */
export function mayBringBack(d: OrgData, table: string, r: Row) {
  const replaced = [...d.buys, ...d.runs, ...d.sales, ...d.expenses].some((x) => x.replaces === r.id);
  if (table === 'cash_counts' || table === 'payments' || n(r.advance_rp) || r.kind === 'repay' || replaced) refuse('Catatan sudah dihapus.');
}

/** What should be in the cash box when it is counted. */
export function cashExpected(d: OrgData, row: Row, now: string): Row {
  const box = cashSince(d, row.mill_id, now);
  return { expected_rp: box?.expected ?? null, since: box?.since ?? null, parts: box?.parts ?? null };
}
