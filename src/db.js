// Talking to Supabase: load records, and save new ones through a small outbox
// so the gate clerk can keep working with no signal.
import { createClient } from '@supabase/supabase-js';
import { uuid, isRetryable, mergeRows, newestChange, anyNew } from './sync.js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(URL && KEY);
export const sb = configured ? createClient(URL, KEY) : null;

const LS = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full: keep going */ } },
};
export const store = LS;

// Which table each part of the app's data comes from.
const MILL_TABLES = { gate: 'gate_visits', buys: 'paddy_purchases', runs: 'milling_runs', sales: 'sales' };
const KEEP_DAYS = 90; // enough for the 8-week calendar plus the 30 days each of its days looks back on
const FULL_EVERY = 15 * 60000; // download everything again now and then, to be safe

/** True when the error means "could not reach the server (or the login ran out)" rather than "the server said no". */
export const isNetErr = isRetryable;

async function fetchAll(make) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

/** The companies this person belongs to, and their own membership rows. */
export async function myOrgs() {
  const { data: mem, error } = await sb.from('memberships').select('org_id, mill_id, role, email');
  if (error) throw error;
  const ids = [...new Set(mem.map((m) => m.org_id))];
  if (!ids.length) return { orgs: [], mine: mem };
  const { data: orgs, error: e2 } = await sb.from('organizations').select('id, name').in('id', ids).order('created_at');
  if (e2) throw e2;
  return { orgs, mine: mem };
}

/**
 * Everything one company needs on screen. Saved on the phone so it opens with no signal.
 * With `prev` (the last copy), only records that changed since then are downloaded.
 */
export async function loadOrg(orgId, prev = null) {
  const now = Date.now();
  const cutoff = now - KEEP_DAYS * 86400000;
  const since = new Date(cutoff).toISOString();
  const mills = await fetchAll(() => sb.from('mills').select('*').eq('org_id', orgId).is('deleted_at', null).order('created_at'));
  const ids = mills.map((m) => m.id);
  const sameIds = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const delta = !!prev && prev.orgId === orgId && prev.fullAt && now - prev.fullAt < FULL_EVERY && sameIds((prev.mills || []).map((m) => m.id), ids);
  let allFull = true;
  // Unpaid purchases and sales are kept whatever their age, so old debts are never forgotten.
  const OWED = { buys: 'owedBuys', sales: 'owedSales' };
  const owed = {};
  const big = async (key, table) => {
    if (!ids.length) { if (OWED[key]) owed[OWED[key]] = []; return []; }
    const t = delta ? newestChange(prev[key]) : null;
    const ok = OWED[key] && (!delta || Array.isArray(prev[OWED[key]]));
    if (t != null && (!OWED[key] || ok)) {
      allFull = false;
      const changed = await fetchAll(() => sb.from(table).select('*').in('mill_id', ids).gte('updated_at', new Date(t - 60000).toISOString()).order('id'));
      if (anyNew(prev[key], changed)) (big.changed ||= new Set()).add(key);
      if (OWED[key]) owed[OWED[key]] = mergeRows(prev[OWED[key]], changed, 0).filter((r) => !r.paid);
      return mergeRows(prev[key], changed, cutoff);
    }
    (big.changed ||= new Set()).add(key);
    const [rows, unpaid] = await Promise.all([
      fetchAll(() => sb.from(table).select('*').in('mill_id', ids).gte('created_at', since).is('deleted_at', null).order('id')),
      OWED[key] ? fetchAll(() => sb.from(table).select('*').in('mill_id', ids).eq('paid', false).is('deleted_at', null).order('id')) : null,
    ]);
    if (OWED[key]) owed[OWED[key]] = unpaid;
    return rows;
  };
  const sinceDay = new Date(cutoff + 7 * 3600000).toISOString().slice(0, 10);
  const none = () => [];
  const changedSmall = new Set();
  // A small table: everything on a full load; after that only rows whose change time moved.
  const small = async (key, full, since2, cut, keep = () => true) => {
    if (!full) return [];
    const t = delta ? newestChange(prev[key]) : null;
    if (t == null) { changedSmall.add(key); return fetchAll(full); }
    allFull = false;
    const changed = await fetchAll(() => since2().gte('updated_at', new Date(t - 60000).toISOString()).order('id'));
    if (anyNew(prev[key], changed)) changedSmall.add(key);
    return mergeRows(prev[key], changed, cut).filter(keep);
  };
  const [farmers, buyers, members, tax, stock, machines, expenses, advances, orders, , , gate, buys, runs, sales] = await Promise.all([
    fetchAll(() => sb.from('farmers').select('*').eq('org_id', orgId).is('deleted_at', null).order('name')),
    fetchAll(() => sb.from('buyers').select('*').eq('org_id', orgId).is('deleted_at', null).order('name')),
    fetchAll(() => sb.from('memberships').select('*').eq('org_id', orgId).order('created_at')),
    sb.from('tax_settings').select('*').eq('org_id', orgId).maybeSingle().then((r) => { if (r.error) throw r.error; return r.data; }),
    ids.length ? fetchAll(() => sb.from('mill_stock').select('*').in('mill_id', ids).order('item')) : [],
    ids.length ? fetchAll(() => sb.from('machines').select('*').in('mill_id', ids).is('deleted_at', null).order('created_at')) : [],
    // Expenses of the last 90 days; every advance; open orders and those of the last 90 days.
    // Roles that may not read them get []. After the first load, only what changed comes down.
    small('expenses', ids.length ? () => sb.from('expenses').select('*').in('mill_id', ids).gte('spent_on', sinceDay).is('deleted_at', null).order('id') : null,
      () => sb.from('expenses').select('*').in('mill_id', ids), cutoff),
    small('advances', () => sb.from('advances').select('*').eq('org_id', orgId).is('deleted_at', null).order('id'),
      () => sb.from('advances').select('*').eq('org_id', orgId), 0),
    small('orders', ids.length ? () => sb.from('orders').select('*').in('mill_id', ids).is('deleted_at', null).or(`closed_at.is.null,created_at.gte."${since}"`).order('id') : null,
      () => sb.from('orders').select('*').in('mill_id', ids), 0, (o) => !o.closed_at || Date.parse(o.created_at) >= cutoff),
    null, null, // the two totals below are filled in once the changes are known
    ...Object.entries(MILL_TABLES).map(([k, t]) => big(k, t)),
  ]);
  // What farmers still owe on advances is read every time: a purchase at a mill this person cannot
  // see can change it, and it is one short row per farmer. How much of each order was delivered is
  // read again only when the orders or sales changed (or on a full load).
  const moved = (k) => !delta || changedSmall.has(k) || (big.changed && big.changed.has(k));
  const [advBal2, orderStatus2] = await Promise.all([
    fetchAll(() => sb.from('advance_balance').select('*').eq('org_id', orgId).order('farmer_id')),
    !ids.length ? [] : moved('orders') || moved('sales') || !prev?.orderStatus ? fetchAll(() => sb.from('order_status').select('*').in('mill_id', ids).order('order_id')) : prev.orderStatus,
  ]);
  const data = { orgId, at: now, fullAt: allFull ? now : prev.fullAt, mills, farmers, buyers, members, tax, stock, machines, expenses, advances, advBal: advBal2, orders, orderStatus: orderStatus2, gate, buys, runs, sales, ...owed };
  LS.set('giling:data:' + orgId, data);
  return data;
}
/** Do two copies of a company's data hold the same records? */
export function sameData(a, b) {
  if (!a || !b) return false;
  const strip = ({ at, fullAt, ...rest }) => rest;
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}
export const cachedOrg = (orgId) => LS.get('giling:data:' + orgId, null);

// ------------------------------------------------------------ outbox

const OUT = 'giling:outbox';
// Records belong to the person who typed them; on a shared phone each person only sends their own.
let me = '';
export const setUser = (email) => { me = email || ''; };
const allOut = () => LS.get(OUT, []);
export const outbox = () => allOut().filter((x) => x.user === me);
/** Forget the saved copies of company data (on sign out). Unsent records are kept. */
export function clearCache() {
  try { Object.keys(localStorage).filter((k) => k.startsWith('giling:data:') || k === 'giling:me').forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
}

/**
 * Everything one company has on the server, hidden records too, for the owner's backup file.
 * Read fresh (never from the phone's copy), so the file is complete.
 */
export async function backupOrg(orgId) {
  const byOrg = (t) => fetchAll(() => sb.from(t).select('*').eq('org_id', orgId).order('created_at').order('id'));
  const [organizations, mills, memberships, farmers, buyers, tax_settings] = await Promise.all([
    fetchAll(() => sb.from('organizations').select('*').eq('id', orgId)),
    byOrg('mills'), byOrg('memberships'), byOrg('farmers'), byOrg('buyers'),
    fetchAll(() => sb.from('tax_settings').select('*').eq('org_id', orgId)),
  ]);
  const ids = mills.map((m) => m.id);
  const byMill = (t) => (ids.length ? fetchAll(() => sb.from(t).select('*').in('mill_id', ids).order('created_at').order('id')) : []);
  const [gate_visits, paddy_purchases, milling_runs, sales, stock_adjustments, machines, expenses, orders] = await Promise.all(
    ['gate_visits', 'paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments', 'machines', 'expenses', 'orders'].map(byMill));
  const advances = await byOrg('advances');
  return { organizations, mills, memberships, farmers, buyers, tax_settings, gate_visits, paddy_purchases, milling_runs, sales, stock_adjustments, machines, expenses, advances, orders };
}

/** Forget saved copies of companies this person no longer belongs to. */
export function forgetOtherOrgs(keepIds) {
  try { Object.keys(localStorage).filter((k) => k.startsWith('giling:data:') && !keepIds.includes(k.slice(12))).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
}

/**
 * Save a new record. It goes into the outbox first (with an id made here),
 * then is sent. Sending the same id twice saves it once.
 * `local` holds extra fields only for showing it before the server has it.
 */
export function queue(orgId, table, row, local = {}) {
  const item = { user: me, orgId, table, row: { id: uuid(), ...row }, local: { created_at: new Date().toISOString(), ...local } };
  LS.set(OUT, [...allOut(), item]);
  return item.row.id;
}

let flushing = null;
/** Send what is waiting. Resolves to { sent, failed: [{item, error}], offline }. */
export function flush() {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0, offline = false;
    const failed = [];
    if (outbox().length) {
      // Renews the login first if it ran out while the phone had no signal.
      try { await sb.auth.getSession(); } catch { /* try sending anyway */ }
    }
    while (true) {
      const list = outbox();
      const item = list[0];
      if (!item) break;
      let error = null;
      try {
        const r = await sb.from(item.table).upsert(item.row, { onConflict: 'id', ignoreDuplicates: true });
        if (r.error) error = Object.assign(r.error, { status: r.status });
      } catch (e) { error = { message: String(e), status: 0 }; }
      if (error && isRetryable(error)) { offline = true; break; }
      // Sent, or refused for good (no permission, bad number): either way it leaves the outbox.
      LS.set(OUT, allOut().filter((x) => x.row.id !== item.row.id));
      if (error) failed.push({ item, error });
      else sent++;
    }
    return { sent, failed, offline };
  })().finally(() => { flushing = null; });
  return flushing;
}

/** The server's records plus the ones still in the outbox, marked _pending. */
export function withPending(data, orgId) {
  if (!data) return data;
  const key = Object.fromEntries(Object.entries({ ...MILL_TABLES, farmers: 'farmers', buyers: 'buyers', adj: 'stock_adjustments', expenses: 'expenses', advances: 'advances', orders: 'orders' }).map(([k, v]) => [v, k]));
  const d = { ...data };
  for (const it of outbox()) {
    if (it.orgId !== orgId || !key[it.table]) continue;
    const k = key[it.table];
    if ((d[k] || []).some((r) => r.id === it.row.id)) continue;
    d[k] = [...(d[k] || []), { ...it.row, ...it.local, _pending: true }];
  }
  return d;
}

/** Change something that is already saved (needs signal). Throws on failure. */
export async function update(table, match, values) {
  let q = sb.from(table).update(values);
  for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
  const { data, error, status } = await q.select();
  if (error) throw Object.assign(error, { status });
  if (!data.length) throw Object.assign(new Error('not allowed'), { code: '42501' });
  return data;
}
export async function insert(table, row) {
  const { data, error, status } = await sb.from(table).insert(row).select();
  if (error) throw Object.assign(error, { status });
  return data;
}
export async function remove(table, match) {
  let q = sb.from(table).delete();
  for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
  const { data, error, status } = await q.select();
  if (error) throw Object.assign(error, { status });
  if (!data.length) throw Object.assign(new Error('not allowed'), { code: '42501' });
}
export async function rpc(name, args) {
  const { data, error, status } = await sb.rpc(name, args);
  if (error) throw Object.assign(error, { status });
  return data;
}
