// Talking to Supabase: load records, and save new ones through a small outbox
// so the gate clerk can keep working with no signal.
import { createClient } from '@supabase/supabase-js';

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
const KEEP_DAYS = 62;

/** True when the error means "could not reach the server" rather than "the server said no". */
export const isNetErr = (e) => !e || e.status === 0 || /fetch|network|load failed|timeout/i.test(`${e.message} ${e.details || ''}`);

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

/** Everything one company needs on screen. Saved on the phone so it opens with no signal. */
export async function loadOrg(orgId) {
  const since = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  const mills = await fetchAll(() => sb.from('mills').select('*').eq('org_id', orgId).is('deleted_at', null).order('created_at'));
  const ids = mills.map((m) => m.id);
  const byMill = (t, extra = (q) => q) => (ids.length ? fetchAll(() => extra(sb.from(t).select('*').in('mill_id', ids)).order('id')) : Promise.resolve([]));
  const [farmers, buyers, members, tax, stock, machines, gate, buys, runs, sales] = await Promise.all([
    fetchAll(() => sb.from('farmers').select('*').eq('org_id', orgId).is('deleted_at', null).order('name')),
    fetchAll(() => sb.from('buyers').select('*').eq('org_id', orgId).is('deleted_at', null).order('name')),
    fetchAll(() => sb.from('memberships').select('*').eq('org_id', orgId).order('created_at')),
    sb.from('tax_settings').select('*').eq('org_id', orgId).maybeSingle().then((r) => { if (r.error) throw r.error; return r.data; }),
    ids.length ? fetchAll(() => sb.from('mill_stock').select('*').in('mill_id', ids).order('item')) : [],
    byMill('machines', (q) => q.is('deleted_at', null)),
    ...Object.values(MILL_TABLES).map((t) => byMill(t, (q) => q.gte('created_at', since).is('deleted_at', null))),
  ]);
  const data = { orgId, at: Date.now(), mills, farmers, buyers, members, tax, stock, machines, gate, buys, runs, sales };
  LS.set('giling:data:' + orgId, data);
  return data;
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
 * Save a new record. It goes into the outbox first (with an id made here),
 * then is sent. Sending the same id twice saves it once.
 * `local` holds extra fields only for showing it before the server has it.
 */
export function queue(orgId, table, row, local = {}) {
  const item = { user: me, orgId, table, row: { id: crypto.randomUUID(), ...row }, local: { created_at: new Date().toISOString(), ...local } };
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
    while (true) {
      const list = outbox();
      const item = list[0];
      if (!item) break;
      let error = null;
      try {
        ({ error } = await sb.from(item.table).upsert(item.row, { onConflict: 'id', ignoreDuplicates: true }));
      } catch (e) { error = { message: String(e), status: 0 }; }
      if (error && isNetErr(error)) { offline = true; break; }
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
  const key = Object.fromEntries(Object.entries({ ...MILL_TABLES, farmers: 'farmers', buyers: 'buyers' }).map(([k, v]) => [v, k]));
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
  const { data, error } = await q.select();
  if (error) throw error;
  if (!data.length) throw Object.assign(new Error('not allowed'), { code: '42501' });
  return data;
}
export async function insert(table, row) {
  const { data, error } = await sb.from(table).insert(row).select();
  if (error) throw error;
  return data;
}
export async function remove(table, match) {
  let q = sb.from(table).delete();
  for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
  const { data, error } = await q.select();
  if (error) throw error;
  if (!data.length) throw Object.assign(new Error('not allowed'), { code: '42501' });
}
export async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}
