// Preview mode (npm run build:preview): the app runs on its own with the sample mill, with no server.
// What someone records is kept in this browser only, and worked out here the way the database would.
// None of this is in the real app: it is only imported when NEXT_PUBLIC_PREVIEW is set.
import type { Id, Item, OrgData, OutboxItem } from './types';

export interface PreviewUser { email: string; userId: Id; owner: boolean; limit: number | null; orgId: Id }
type Row = Record<string, any>;

const DAY = 86400000;
const DATES = new Set(['spent_on', 'given_on', 'due_on', 'last_service_on']);
const KEY = 'giling:preview';

/** Move every date in the sample forward by whole days, so "today" in the sample is today. */
function shift(v: any, days: number): any {
  if (Array.isArray(v)) return v.map((x) => shift(x, days));
  if (!v || typeof v !== 'object') return v;
  const out: Row = {};
  for (const [k, x] of Object.entries(v)) {
    if (typeof x === 'string' && (k.endsWith('_at') || k === 'at' || k === 'since') && /^\d{4}-\d\d-\d\dT/.test(x)) out[k] = new Date(Date.parse(x) + days * DAY).toISOString();
    else if (typeof x === 'string' && DATES.has(k) && /^\d{4}-\d\d-\d\d$/.test(x)) out[k] = new Date(Date.parse(x + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10);
    else out[k] = shift(x, days);
  }
  return out;
}

const b64u = (o: unknown): string => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Puts the sample company and a signed-in owner in this browser, unless they are there already. */
export async function seed(storageKey: string): Promise<any> {
  let ls: any;
  try { ls = window.localStorage; ls.setItem('giling:t', '1'); ls.removeItem('giling:t'); } catch {
    // Storage is blocked in this frame: keep everything in memory for this visit.
    const mem = new Map<string, string>();
    ls = { getItem: (k: string) => (mem.has(k) ? mem.get(k) : null), setItem: (k: string, v: unknown) => mem.set(k, String(v)), removeItem: (k: string) => mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() };
    try { Object.defineProperty(window, 'localStorage', { value: ls, configurable: true }); } catch { /* keep going */ }
  }
  const snap = await (await fetch(new URL('preview-data.json', document.baseURI))).json();
  const fresh = ls.getItem(KEY) !== snap.version || !ls.getItem('giling:data:' + snap.orgId);
  if (fresh) {
    const days = Math.round((Date.now() - Date.parse(snap.at)) / DAY);
    const data = shift(snap.data, days);
    data.at = Date.now(); data.fullAt = Date.now();
    // the sales per month, worked out again from the moved dates
    data.turnover = [];
    for (const r of data.sales || []) if (!r.deleted_at) effects(data, 'sales', { ...r, kg: 0 }, 1);
    ls.setItem('giling:data:' + snap.orgId, JSON.stringify(data));
    ls.setItem('giling:me', JSON.stringify(snap.me));
    ls.setItem('giling:org', JSON.stringify(snap.orgId));
    ls.setItem('giling:outbox', '[]');
    ls.setItem(KEY, snap.version);
  }
  if (fresh || !ls.getItem(storageKey)) {
    const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 86400;
    const user = { id: snap.userId, aud: 'authenticated', role: 'authenticated', email: snap.me.email, email_confirmed_at: snap.at, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: snap.at };
    const token = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: snap.userId, email: snap.me.email, role: 'authenticated', aud: 'authenticated', aal: 'aal1', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }], exp })}.preview`;
    ls.setItem(storageKey, JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: exp - Math.floor(Date.now() / 1000), expires_at: exp, refresh_token: 'preview', user }));
  }
  return snap;
}

// ------------------------------------------------------------ the server's work, done here

const TABLE_KEY: Record<string, string> = { gate_visits: 'gate', paddy_purchases: 'buys', milling_runs: 'runs', sales: 'sales', stock_adjustments: 'adj', farmers: 'farmers', buyers: 'buyers', expenses: 'expenses', advances: 'advances', orders: 'orders', cash_counts: 'cash', machines: 'machines', mills: 'mills', memberships: 'members', permits: 'permits' };
const n = (v: unknown): number => Number(v) || 0;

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
function effects(d: OrgData, table: string, r: Row, sign: 1 | -1): void {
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
function cashExpected(d: OrgData, row: Row, now: string): Row {
  const last = (d.cash || []).filter((c) => c.mill_id === row.mill_id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  if (!last) return { expected_rp: null, since: null, parts: null };
  const since = last.created_at, after = (t: string | null | undefined) => t && t > since && t <= now;
  const m = <T extends { mill_id: Id | null }>(rows: T[] | undefined): T[] => (rows || []).filter((r) => r.mill_id === row.mill_id);
  const sales = m(d.sales).filter((r) => r.paid && after(r.paid_at)).reduce((a, r) => a + n(r.total_rp), 0);
  const paddy = m(d.buys).filter((r) => r.paid && after(r.paid_at)).reduce((a, r) => a + n(r.total_rp) - n(r.advance_rp), 0);
  const expenses = m(d.expenses).filter((r) => after(r.approved_at)).reduce((a, r) => a + n(r.amount_rp), 0);
  const adv = m(d.advances).filter((r) => after(r.approved_at));
  const advances = adv.filter((r) => r.kind === 'give').reduce((a, r) => a + n(r.amount_rp), 0);
  const repaid = adv.filter((r) => r.kind === 'repay').reduce((a, r) => a + n(r.amount_rp), 0);
  const parts = { opening: n(last.counted_rp), sales, repaid, paddy, expenses, advances };
  return { since, parts, expected_rp: parts.opening + sales + repaid - paddy - expenses - advances };
}

/** Saves an outbox record into the saved copy, as the server would. */
export function apply(d: any, item: Pick<OutboxItem, 'table' | 'row' | 'local' | 'photo'>, me: PreviewUser): void {
  const key = TABLE_KEY[item.table];
  if (!key) return;
  const now = new Date().toISOString();
  const r: Row = { ...item.row, ...item.local, created_at: item.local?.created_at || now, created_by: me.userId, updated_at: now };
  delete r._pending;
  const owner = me.owner, limit = me.limit;
  if (item.table === 'paddy_purchases') {
    r.net_kg = n(r.gross_kg) - n(r.deduction_kg);
    r.total_rp = Math.round(r.net_kg * n(r.price_per_kg));
    const owes = (d.advBal || []).find((x: Row) => x.farmer_id === r.farmer_id)?.left_rp || 0;
    r.advance_rp = Math.max(0, Math.min(n(r.advance_rp), n(owes), r.total_rp));
    r.paid = !!r.paid; r.paid_at = r.paid ? now : null;
    if (item.photo?.data) r._photo = item.photo.data;
  }
  if (item.table === 'sales') { r.total_rp = Math.round(n(r.kg) * n(r.price_per_kg)); r.paid = !!r.paid; r.paid_at = r.paid ? now : null; }
  if (item.table === 'advances' || item.table === 'expenses') {
    const waits = limit && !owner && n(r.amount_rp) > limit && (item.table === 'expenses' || r.kind !== 'repay');
    r.approved_at = waits ? null : now; r.approved_by = waits ? null : me.userId;
  }
  if (item.table === 'cash_counts') Object.assign(r, cashExpected(d, r, now), { created_at: now });
  if (item.table === 'memberships' && r.email) r.email = String(r.email).toLowerCase();
  d[key] = [...(d[key] || []).filter((x: Row) => x.id !== r.id), r];
  if (key === 'buys' && !r.paid) d.owedBuys = [...(d.owedBuys || []), r];
  if (key === 'sales' && !r.paid) d.owedSales = [...(d.owedSales || []), r];
  effects(d, item.table, r, 1);
}

/** A change to a saved record (hide, paid, approve, close, settings), as the server would allow it. */
export function change(d: any, table: string, match: Row, values: Row, me: PreviewUser): Row[] {
  const key = ({ organizations: null, tax_settings: null } as Row)[table] === undefined ? TABLE_KEY[table] : null;
  const now = new Date().toISOString();
  if (table === 'tax_settings') { d.tax = { ...(d.tax || {}), ...values }; return [d.tax]; }
  if (!key) return [];
  const hit: Row[] = [];
  d[key] = (d[key] || []).map((r: Row) => {
    if (!Object.entries(match).every(([k, v]) => r[k] === v)) return r;
    const x: Row = { ...r, ...values, updated_at: now };
    if ('paid' in values && values.paid && !r.paid) x.paid_at = now;
    if ('approved_at' in values) { x.approved_at = now; x.approved_by = me.userId; }
    if ('pay_ok_at' in values) { x.pay_ok_at = now; x.pay_ok_by = me.userId; }
    if (values.deleted_at && !r.deleted_at) effects(d, table, r, -1);
    if ('approved_at' in values && !r.approved_at && table === 'advances') effects(d, table, x, 1);
    hit.push(x);
    (d.activity ||= []).unshift({ id: Date.now() + hit.length, table_name: table, row_id: r.id, action: 'UPDATE', at: now, user_id: me.userId, email: me.email, fields: r, changed: Object.keys(values).filter((k) => k !== 'updated_at') });
    return x;
  });
  d[key] = d[key].filter((r: Row) => !r.deleted_at);
  if (key === 'buys') d.owedBuys = (d.owedBuys || []).map((r: Row) => hit.find((h) => h.id === r.id) || r).filter((r: Row) => !r.paid && !r.deleted_at);
  if (key === 'sales') d.owedSales = (d.owedSales || []).map((r: Row) => hit.find((h) => h.id === r.id) || r).filter((r: Row) => !r.paid && !r.deleted_at);
  return hit;
}
