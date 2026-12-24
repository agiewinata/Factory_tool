// Talking to Supabase: load records, and save new ones through a small outbox
// so the gate clerk can keep working with no signal.
import { createClient } from '@supabase/supabase-js';
import { uuid, isRetryable, mergeRows, newestChange, anyNew } from './sync.js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
/** The stand-alone preview with the sample mill (npm run build:preview); false in the real app. */
export const PREVIEW = import.meta.env.VITE_PREVIEW === '1';
let PV = null; // the preview's own copy of the server's work, loaded only in preview builds
export const usePreview = (mod) => { PV = mod; };
const pvMe = () => {
  const me = LS.get('giling:me', {}), org = (me.orgs || []).find((o) => o.id === LS.get('giling:org', null)) || (me.orgs || [])[0] || {};
  const mine = (me.mine || []).find((m) => m.org_id === org.id);
  return { email: me.email, userId: me.userId, owner: mine?.role === 'owner', limit: org.approve_over_rp || null, orgId: org.id };
};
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
  if (PREVIEW) { const me = LS.get('giling:me', { orgs: [], mine: [] }); return { orgs: me.orgs, mine: me.mine }; }
  const { data: mem, error } = await sb.from('memberships').select('org_id, mill_id, role, email');
  if (error) throw error;
  const ids = [...new Set(mem.map((m) => m.org_id))];
  if (!ids.length) return { orgs: [], mine: mem };
  const { data: orgs, error: e2 } = await sb.from('organizations').select('id, name, approve_over_rp').in('id', ids).order('created_at');
  if (e2) throw e2;
  return { orgs, mine: mem };
}

/**
 * Everything one company needs on screen. Saved on the phone so it opens with no signal.
 * With `prev` (the last copy), only records that changed since then are downloaded.
 */
export async function loadOrg(orgId, prev = null) {
  if (PREVIEW) { const d = LS.get('giling:data:' + orgId, null); if (d) { d.at = Date.now(); } return d; }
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
  // Who hid, paid, approved or changed what in the last 30 days (owners only; others get []).
  // New records are not listed here: each record already says who made it.
  const changes = async () => {
    const old = delta && Array.isArray(prev.activity) ? prev.activity : null;
    const top = old && old.length ? old[0].id : null;
    let q = () => sb.from('activity').select('id, table_name, row_id, action, at, user_id, email, fields, changed').eq('org_id', orgId).neq('action', 'INSERT').gte('at', new Date(now - 30 * 864e5).toISOString());
    if (top != null) { const base = q; q = () => base().gt('id', top); }
    const got = await fetchAll(() => q().order('id', { ascending: false }));
    const cut = now - 30 * 864e5;
    return [...got, ...(old || [])].filter((r) => Date.parse(r.at) >= cut);
  };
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
  const [farmers, buyers, members, tax, stock, machines, expenses, advances, orders, , , cash, adj, people, activity, permits, gate, buys, runs, sales] = await Promise.all([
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
    // Cash counts of the last 90 days, stock recounts of the last 90 days (for missing-rice alerts),
    // staff names, and for owners the last 14 days of who changed what. Others get [].
    small('cash', ids.length ? () => sb.from('cash_counts').select('*').in('mill_id', ids).gte('created_at', since).is('deleted_at', null).order('id') : null,
      () => sb.from('cash_counts').select('*').in('mill_id', ids), cutoff),
    ids.length ? fetchAll(() => sb.from('stock_adjustments').select('*').in('mill_id', ids).gte('created_at', since).is('deleted_at', null).order('id')) : [],
    fetchAll(() => sb.from('org_people').select('user_id, email').eq('org_id', orgId).order('user_id')),
    changes(),
    // Permits: every one that is not hidden (a few dozen at most).
    small('permits', () => sb.from('permits').select('*').eq('org_id', orgId).is('deleted_at', null).order('id'),
      () => sb.from('permits').select('*').eq('org_id', orgId), 0),
    ...Object.entries(MILL_TABLES).map(([k, t]) => big(k, t)),
  ]);
  // What farmers still owe on advances is read every time: a purchase at a mill this person cannot
  // see can change it, and it is one short row per farmer. How much of each order was delivered is
  // read again only when the orders or sales changed (or on a full load).
  const moved = (k) => !delta || changedSmall.has(k) || (big.changed && big.changed.has(k));
  // Sales per month (this year and last) for the tax sums: read again only when sales changed.
  const [advBal2, orderStatus2, turnover] = await Promise.all([
    fetchAll(() => sb.from('advance_balance').select('*').eq('org_id', orgId).order('farmer_id')),
    !ids.length ? [] : moved('orders') || moved('sales') || !prev?.orderStatus ? fetchAll(() => sb.from('order_status').select('*').in('mill_id', ids).order('order_id')) : prev.orderStatus,
    !ids.length ? [] : moved('sales') || !prev?.turnover ? fetchAll(() => sb.from('monthly_turnover').select('month, total_rp, other_rp').eq('org_id', orgId).order('month')) : prev.turnover,
  ]);
  const data = { orgId, at: now, fullAt: allFull ? now : prev.fullAt, mills, farmers, buyers, members, tax, stock, machines, expenses, advances, advBal: advBal2, orders, orderStatus: orderStatus2, turnover, cash, adj, people, activity, permits, gate, buys, runs, sales, ...owed };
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
  const [gate_visits, paddy_purchases, milling_runs, sales, stock_adjustments, machines, expenses, orders, cash_counts] = await Promise.all(
    ['gate_visits', 'paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments', 'machines', 'expenses', 'orders', 'cash_counts'].map(byMill));
  const [advances, permits] = await Promise.all([byOrg('advances'), byOrg('permits')]);
  return { organizations, mills, memberships, farmers, buyers, tax_settings, gate_visits, paddy_purchases, milling_runs, sales, stock_adjustments, machines, expenses, advances, orders, cash_counts, permits };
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
export function queue(orgId, table, row, local = {}, extra = {}) {
  const item = { user: me, orgId, table, row: { id: uuid(), ...row }, local: { created_at: new Date().toISOString(), ...local }, ...extra };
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
    if (PREVIEW) {
      const me = pvMe();
      for (const item of outbox()) {
        const d = LS.get('giling:data:' + item.orgId, null);
        if (d) { PV.apply(d, item, me); LS.set('giling:data:' + item.orgId, d); }
        LS.set(OUT, allOut().filter((x) => x.row.id !== item.row.id));
        sent++;
      }
      return { sent, failed, offline };
    }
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
        // A scale photo goes first; the purchase is only sent once the photo is there.
        if (item.photo && !item.photoSent) {
          const blob = dataBlob(item.photo.data);
          const up = await sb.storage.from('scale').upload(item.photo.path, blob, { contentType: 'image/jpeg' });
          if (up.error && !/exist|duplicate/i.test(up.error.message || '')) throw Object.assign(up.error, { status: Number(up.error.status || up.error.statusCode || 0), code: undefined, photo: true });
          LS.set(OUT, allOut().map((x) => (x.row.id === item.row.id ? { ...x, photoSent: true, photo: { path: x.photo.path } } : x)));
        }
        const r = await sb.from(item.table).upsert(item.row, { onConflict: 'id', ignoreDuplicates: true });
        if (r.error) error = Object.assign(r.error, { status: r.status });
      } catch (e) { error = e && e.photo ? e : { message: String(e), status: 0 }; }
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
  const key = Object.fromEntries(Object.entries({ ...MILL_TABLES, farmers: 'farmers', buyers: 'buyers', adj: 'stock_adjustments', expenses: 'expenses', advances: 'advances', orders: 'orders', cash: 'cash_counts', permits: 'permits' }).map(([k, v]) => [v, k]));
  const d = { ...data };
  for (const it of outbox()) {
    if (it.orgId !== orgId || !key[it.table]) continue;
    const k = key[it.table];
    if ((d[k] || []).some((r) => r.id === it.row.id)) continue;
    d[k] = [...(d[k] || []), { ...it.row, ...it.local, _pending: true, ...(it.photo?.data ? { _photo: it.photo.data } : {}) }];
  }
  return d;
}

/** Change something that is already saved (needs signal). Throws on failure. */
export async function update(table, match, values) {
  if (PREVIEW) {
    const me = pvMe();
    if (table === 'organizations') {
      const all = LS.get('giling:me', {});
      all.orgs = (all.orgs || []).map((o) => (o.id === match.id ? { ...o, ...values } : o));
      LS.set('giling:me', all);
      return all.orgs.filter((o) => o.id === match.id);
    }
    const d = LS.get('giling:data:' + me.orgId, null);
    const hit = d ? PV.change(d, table, match, values, me) : [];
    if (d) LS.set('giling:data:' + me.orgId, d);
    if (!hit.length) throw Object.assign(new Error('not allowed'), { code: '42501' });
    return hit;
  }
  let q = sb.from(table).update(values);
  for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
  const { data, error, status } = await q.select();
  if (error) throw Object.assign(error, { status });
  if (!data.length) throw Object.assign(new Error('not allowed'), { code: '42501' });
  return data;
}
export async function insert(table, row) {
  if (PREVIEW) {
    const me = pvMe(), d = LS.get('giling:data:' + me.orgId, null);
    const item = { table, row: { id: uuid(), ...row }, local: {} };
    if (d) { PV.apply(d, item, me); LS.set('giling:data:' + me.orgId, d); }
    return [item.row];
  }
  const { data, error, status } = await sb.from(table).insert(row).select();
  if (error) throw Object.assign(error, { status });
  return data;
}
export async function remove(table, match) {
  if (PREVIEW) {
    const me = pvMe(), d = LS.get('giling:data:' + me.orgId, null);
    if (d && table === 'memberships') { d.members = (d.members || []).filter((m) => m.id !== match.id); LS.set('giling:data:' + me.orgId, d); }
    return;
  }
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

const PHOTOS = new Map();
/** A scale photo as a link the page can show (read with the person's own login; kept for the session). */
export async function photoUrl(path) {
  if (PHOTOS.has(path)) return PHOTOS.get(path);
  const p = sb.storage.from('scale').download(path).then(({ data, error }) => {
    if (error) { PHOTOS.delete(path); throw error; }
    return globalThis.URL.createObjectURL(data);
  });
  PHOTOS.set(path, p);
  return p;
}

/** A data: link (as kept in the outbox) back into a file, without fetch (the page's rules block data: fetches). */
export function dataBlob(url) {
  const [head, b64] = String(url).split(',');
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg' });
}
