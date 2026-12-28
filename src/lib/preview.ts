// The demo (npm run demo): the app with a sample mill and no server. It gets the same requests as the real API and answers them
// from this browser, the way the database would. What someone records stays in this browser only.
// None of this is in the real app: it is only loaded when NEXT_PUBLIC_PREVIEW is set.
import { PREVIEW, problem, type Answerer, type Ask } from './api';
import { dayKey, daysBetween } from './model/time.ts';
import { photoFile, photoText } from './outbox';
import { plantSample, type Sample } from './preview-seed';
import { cashExpected, effects, n, type Row } from './preview-rules';
import { ROUTES as ADDRESSES } from './records';
import { forgetCompanies, saved } from './storage';
import type { Activity, Id, Me } from './types';

const DAY = 86400000;
const KEY = 'giling:demo';
/** Change this when the sample changes, so nobody keeps an old one. */
const VERSION = 'karawang-1';
const DATES = new Set(['spent_on', 'given_on', 'due_on', 'last_service_on', 'issued_on', 'expires_on']);

let demo: Sample;
/** While the sample is made, every record gets its own time and person; after that it is now, and the owner. */
let then: { at: string; user_id: Id; email: string } | null = null;
const time = () => then?.at ?? new Date().toISOString();
const me = () => then?.user_id ?? demo.me.user.id;
/** The lists of the sample company, by name. */
const lists = () => demo.data as unknown as Record<string, Row[]>;

/** Moves every date forward by whole days, but never past now. */
function shift(v: any, days: number, now: string, key = ''): any {
  if (Array.isArray(v)) return v.map((x) => shift(x, days, now));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, days, now, k)]));
  if (typeof v !== 'string') return v;
  if (DATES.has(key)) return new Date(Date.parse(v.slice(0, 10) + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10);
  if (!/(^at|_at|^since)$/.test(key)) return v;
  const moved = new Date(Date.parse(v) + days * DAY).toISOString();
  return moved > now ? now : moved;
}

/** The demo as it was left, if something was recorded in it. A later day moves all of it along, so today is never empty. */
function lastTime(): Sample | null {
  const last = saved.get<(Sample & { version: string; at: string }) | null>(KEY, null);
  if (last?.version !== VERSION) return null;
  const now = new Date().toISOString(), days = daysBetween(dayKey(last.at), dayKey(now));
  if (days < 1) return last;
  const data = shift(last.data, days, now) as Sample['data'];
  data.turnover = []; // the sales per month, worked out again from the moved dates
  for (const sale of data.sales) if (!sale.deleted_at) effects(data, 'sales', { ...sale, kg: 0 }, 1);
  return { ...last, data };
}
const keep = () => saved.set(KEY, { ...demo, version: VERSION, at: new Date().toISOString() });

/** Opens the demo of last time, or starts a new one with a mill that worked until this very moment. */
export async function seed(): Promise<Me> {
  forgetCompanies();
  const last = lastTime();
  if (last) demo = last;
  else {
    plantSample(Date.now(), (sample) => { demo = sample; }, ({ at, by, table, id, row, change }) => {
      then = { at, ...demo.data.people.find((p) => p.user_id === `demo-${by}`)! };
      if (table === 'tax_settings') Object.assign(demo.data.tax!, row);
      else if (table === 'organizations') Object.assign(demo.me.orgs[0], row);
      else if (change) changeRecord(ADDRESSES[table], id, row);
      else addRecord(ADDRESSES[table], row);
    });
    then = null;
  }
  return demo.me;
}

// ------------------------------------------------------------ the records

/** For each address: its table in the database, and its list in the company's data. */
const RECORDS: Record<string, [table: string, list: string]> = {
  gate: ['gate_visits', 'gate'], purchases: ['paddy_purchases', 'buys'], milling: ['milling_runs', 'runs'], sales: ['sales', 'sales'], stock: ['stock_adjustments', 'adj'],
  farmers: ['farmers', 'farmers'], buyers: ['buyers', 'buyers'], expenses: ['expenses', 'expenses'], advances: ['advances', 'advances'], orders: ['orders', 'orders'],
  cash: ['cash_counts', 'cash'], machines: ['machines', 'machines'], mills: ['mills', 'mills'], team: ['memberships', 'members'], permits: ['permits', 'permits'],
};
const isOwner = () => me() === 'demo-owner';
const limit = () => demo.me.orgs[0]?.approve_over_rp;
/** Paid when it was written down, or (`paid_at`) already before it was written down again. */
const paidNow = (r: Row, now: string) => ({ paid: !!r.paid, paid_at: r.paid ? r.paid_at || now : null, paid_how: r.paid ? r.paid_how || 'cash' : null });
/** An amount above the limit waits for the owner's yes. */
const approval = (r: Row, now: string) => {
  const waits = !!limit() && !isOwner() && n(r.amount_rp) > limit()! && r.kind !== 'repay';
  return { approved_at: waits ? null : now, approved_by: waits ? null : me() };
};
/** What the database fills in by itself on a new record. */
const FILL_IN: Record<string, (r: Row, now: string) => Row> = {
  purchases: (r, now) => {
    const net_kg = n(r.gross_kg) - n(r.deduction_kg), total_rp = Math.round(net_kg * n(r.price_per_kg));
    const owes = n(demo.data.advBal.find((x) => x.farmer_id === r.farmer_id)?.left_rp);
    return { net_kg, total_rp, advance_rp: Math.max(0, Math.min(n(r.advance_rp), owes, total_rp)), ...paidNow(r, now) };
  },
  sales: (r, now) => ({ item: r.item || 'rice', total_rp: Math.round(n(r.kg) * n(r.price_per_kg)), ...paidNow(r, now) }),
  advances: approval,
  expenses: approval,
  cash: (r, now) => cashExpected(demo.data, r, now),
};

/** A record that is written down again: the wrong one is put away, and the right one keeps its time and the time it was paid. */
function takePlace(name: string, { replaces }: Row, now: string): Row {
  if (!replaces) return {};
  const { created_at, paid_at } = changeRecord(name, replaces, { deleted_at: now });
  return { created_at, paid_at };
}
function addRecord(name: string, sent: Row): Row {
  const [table, list] = RECORDS[name], rows = (lists()[list] ||= []);
  const known = rows.find((r) => r.id === sent.id);
  if (known) return known;
  const now = time();
  const row: Row = { id: crypto.randomUUID(), created_at: now, ...sent, ...takePlace(name, sent, now), created_by: me(), updated_at: now };
  Object.assign(row, FILL_IN[name]?.(row, now));
  rows.push(row);
  effects(demo.data, table, row, 1);
  return row;
}

/** Times and names that the server sets itself, whatever was sent. */
const setByServer = (sent: Row, now: string): Row => ({
  ...(sent.paid ? { paid_at: now, paid_how: sent.paid_how || 'cash' } : {}),
  ...('approved_at' in sent ? { approved_at: now, approved_by: me() } : {}),
  ...('pay_ok_at' in sent ? { pay_ok_at: now, pay_ok_by: me() } : {}),
});
/** The list of changes, newest first: 30 days of it, like the server gives. */
function logChange(change: Pick<Activity, 'table_name' | 'row_id' | 'at' | 'fields' | 'changed'>) {
  if (Date.parse(change.at) < Date.now() - 30 * DAY) return;
  const { activity } = demo.data;
  activity.unshift({ id: (activity[0]?.id ?? 0) + 1, action: 'UPDATE', user_id: me(), email: then?.email ?? demo.me.user.email, ...change });
}
function changeRecord(name: string, id: Id, sent: Row): Row {
  const [table, list] = RECORDS[name], before = lists()[list]?.find((r) => r.id === id);
  if (!before) throw problem(403, { code: '42501', message: 'not allowed' });
  const now = time(), old = { ...before };
  Object.assign(before, sent, setByServer(sent, now), { updated_at: now });
  if (sent.deleted_at && !old.deleted_at) effects(demo.data, table, old, -1);
  if (table === 'advances' && 'approved_at' in sent && !old.approved_at) effects(demo.data, table, before, 1);
  logChange({ table_name: table, row_id: id, at: now, fields: old, changed: Object.keys(sent) });
  return before;
}

// ------------------------------------------------------------ the answers

const CHANGING = ['gate', 'buys', 'runs', 'sales', 'cash', 'expenses', 'advances', 'orders', 'permits'];
/** Everything, or (with `since`) only the records that changed, like GET /api/sync. */
function sync(since: Record<string, number> = {}): Row {
  const all = lists(), there = (r: Row) => !r.deleted_at;
  const rows = (key: string) => (all[key] || []).filter(since[key] ? (r) => Date.parse(r.updated_at) >= since[key] - 60000 : there);
  return {
    ...demo.data, more: {},
    ...Object.fromEntries(['mills', 'farmers', 'buyers', 'machines', 'adj'].map((key) => [key, (all[key] || []).filter(there)])),
    ...Object.fromEntries(CHANGING.map((key) => [key, rows(key)])),
    activity: demo.data.activity.filter((a) => a.id > (since.activity || 0)),
    owedBuys: all.buys.filter((r) => there(r) && !r.paid), owedSales: all.sales.filter((r) => there(r) && !r.paid),
  };
}
const backup = () => ({ organizations: demo.me.orgs, tax_settings: [demo.data.tax], ...Object.fromEntries(Object.values(RECORDS).map(([table, list]) => [table, lists()[list] || []])) });

type Route = (sent: any, query: Record<string, string | undefined>, rest: string) => unknown;
const ROUTES: Record<string, Route> = {
  'GET me': () => demo.me,
  'GET sync': (_, { since }) => sync(since ? JSON.parse(since) : {}),
  'GET backup': backup,
  'GET photos': (_, __, path) => photoFile(demo.photos?.[path] || ''),
  'PUT photos': async (photo: Blob, _, path) => { demo.photos = { ...demo.photos, [path]: await photoText(photo) }; return { path }; },
  'PATCH tax': (sent) => Object.assign(demo.data.tax!, sent),
  'PATCH company': (sent) => Object.assign(demo.me.orgs[0], sent),
  'DELETE team': (_, { id }) => { demo.data.members = demo.data.members.filter((m) => m.id !== id); return { id }; },
  'GET auth': () => ({ user: { ...demo.me.user, twoFactorEnabled: false } }),
};
const forRecords: Record<string, (name: string) => Route> = {
  POST: (name) => (sent) => (Array.isArray(sent) ? sent.map((row) => addRecord(name, row)) : addRecord(name, sent)),
  PATCH: (name) => (sent, { id }) => changeRecord(name, id!, sent),
};

export const answer: Answerer = async (path: string, { method = 'GET', query = {}, body }: Ask) => {
  const [name, ...rest] = path.split('/');
  const route = ROUTES[`${method} ${name}`] ?? (RECORDS[name] && forRecords[method]?.(name));
  if (!PREVIEW || !route) throw problem(0); // needs the real server, like making another company
  const result = await route(body, query, rest.join('/'));
  if (method !== 'GET') keep();
  return result instanceof Blob ? result : structuredClone(result);
};
