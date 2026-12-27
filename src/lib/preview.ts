// The demo (npm run demo): the app with a sample mill and no server. It gets the same requests as the real API and answers them
// from this browser, the way the database would. What someone records stays in this browser only.
// None of this is in the real app: it is only loaded when NEXT_PUBLIC_PREVIEW is set.
import { PREVIEW, problem, type Answerer, type Ask } from './api';
import { photoFile } from './outbox';
import { cashExpected, checkPart, effects, mayBringBack, mayHide, mayPay, n, type Row } from './preview-rules';
import { dayKey } from './model/time';
import { saved } from './storage';
import type { Id, Me, OrgData } from './types';

const DAY = 86400000;
const KEY = 'giling:demo';
const DATES = new Set(['spent_on', 'given_on', 'last_given_on', 'due_on', 'last_service_on', 'issued_on', 'expires_on']);

/** The sample as it is in preview/preview-data.json, plus the scale photos taken in the demo. */
interface Sample { version: string; at: string; me: Me; data: OrgData; photos?: Record<string, string> }
let demo: Sample;
/** The lists of the sample company, by name. */
const lists = () => demo.data as unknown as Record<string, Row[]>;

/**
 * Moves every date in the sample forward by whole days, so "today" in the sample is today. Nothing was changed later than `now`:
 * early in the morning a new record would otherwise look older than the sample, and never show.
 */
function shift(v: any, days: number, now: number, key = ''): any {
  if (Array.isArray(v)) return v.map((x) => shift(x, days, now));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, days, now, k)]));
  if (typeof v !== 'string') return v;
  if (DATES.has(key)) return new Date(Date.parse(v.slice(0, 10) + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10);
  if (!/(^at|_at|^since)$/.test(key)) return v;
  const at = Date.parse(v) + days * DAY;
  return new Date(key === 'created_at' ? at : Math.min(at, now)).toISOString(); // startFrom() spreads the created ones
}

/** Opens the demo of last time, or starts a new one from the sample. */
export async function seed(): Promise<Me> {
  const sample = (await import('../../preview/preview-data.json')).default as unknown as Sample;
  const last = saved.get<Sample | null>(KEY, null);
  demo = last?.version === sample.version ? last : startFrom(sample);
  saved.set(KEY, demo);
  return demo.me;
}
function startFrom(sample: Sample): Sample {
  const now = Date.now(), days = (Date.parse(dayKey(now)) - Date.parse(dayKey(sample.at))) / DAY;
  const data: OrgData = shift(sample.data, days, now);
  // What the sample has for later today came just before now instead, and the trucks came a short while ago.
  for (const row of [...data.buys, ...data.runs, ...data.sales, ...(data.owedBuys ?? []), ...(data.owedSales ?? [])]) row.created_at = new Date(Math.min(Date.parse(row.created_at), now - (Date.parse(row.created_at) - now) / 10)).toISOString();
  data.gate.forEach((truck, i) => { truck.arrived_at = truck.created_at = new Date(now - (12 + 26 * i) * 60000).toISOString(); });
  // The sales per month, worked out again from the moved dates.
  data.turnover = [];
  for (const sale of data.sales) effects(data, 'sales', { ...sale, kg: 0 }, 1);
  return { ...sample, data };
}

// ------------------------------------------------------------ the records

/** For each address: its table in the database, and its list in the company's data. */
const RECORDS: Record<string, [table: string, list: string]> = {
  gate: ['gate_visits', 'gate'], purchases: ['paddy_purchases', 'buys'], milling: ['milling_runs', 'runs'], sales: ['sales', 'sales'], stock: ['stock_adjustments', 'adj'],
  farmers: ['farmers', 'farmers'], buyers: ['buyers', 'buyers'], expenses: ['expenses', 'expenses'], advances: ['advances', 'advances'], orders: ['orders', 'orders'],
  cash: ['cash_counts', 'cash'], machines: ['machines', 'machines'], mills: ['mills', 'mills'], team: ['memberships', 'members'], permits: ['permits', 'permits'], payments: ['payments', 'payments'],
};
const me = () => demo.me.user.id;
const isOwner = () => demo.me.mine[0]?.role === 'owner';
const limit = () => demo.me.orgs[0]?.approve_over_rp;
const paidNow = (r: Row, now: string) => ({ paid: !!r.paid, paid_at: r.paid ? now : null, paid_how: r.paid ? r.paid_how || 'cash' : null });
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
  payments: (r) => checkPart(demo.data, r),
  cash: (r, now) => cashExpected(demo.data, r, now),
};

function addRecord(name: string, sent: Row): Row {
  const [table, list] = RECORDS[name], rows = (lists()[list] ||= []);
  const known = rows.find((r) => r.id === sent.id);
  if (known) return known;
  const now = new Date().toISOString();
  const row: Row = { id: crypto.randomUUID(), created_at: now, ...sent, created_by: me(), updated_at: now };
  Object.assign(row, FILL_IN[name]?.(row, now));
  rows.push(row);
  effects(demo.data, table, row, 1);
  if (name === 'payments') logChange(table, row, 'INSERT');
  return row;
}
/** The owner's list of who changed what. New records are not in it, except a payment. */
function logChange(table: string, row: Row, action: 'INSERT' | 'UPDATE', sent: Row = {}) {
  demo.data.activity.unshift({ id: Math.max(Date.now(), (demo.data.activity[0]?.id ?? 0) + 1), table_name: table, row_id: row.id, action, at: new Date().toISOString(), user_id: me(), email: demo.me.user.email, fields: { ...row }, changed: Object.keys(sent) });
}

/** Times and names that the server sets itself, whatever was sent. */
const setByServer = (sent: Row, now: string): Row => ({
  ...('paid' in sent ? paidNow(sent, now) : {}),
  ...('approved_at' in sent ? { approved_at: sent.approved_at && now, approved_by: sent.approved_at && me() } : {}),
  ...('pay_ok_at' in sent ? { pay_ok_at: sent.pay_ok_at && now, pay_ok_by: sent.pay_ok_at && me(), pay_no_why: null } : {}),
});
function changeRecord(name: string, id: Id, sent: Row): Row {
  const [table, list] = RECORDS[name], before = lists()[list]?.find((r) => r.id === id);
  if (!before) throw problem(403, { code: '42501', message: 'not allowed' });
  if (sent.deleted_at) mayHide(demo.data, before);
  if (sent.paid) mayPay(before);
  if ('deleted_at' in sent && !sent.deleted_at) mayBringBack(demo.data, table, before);
  const now = new Date().toISOString(), old = { ...before };
  Object.assign(before, sent, setByServer(sent, now), { updated_at: now });
  if (sent.deleted_at && !old.deleted_at) effects(demo.data, table, old, -1);
  if (old.deleted_at && !before.deleted_at) effects(demo.data, table, before, 1);
  if (table === 'advances' && 'approved_at' in sent) effects(demo.data, table, { ...before, approved_at: now }, old.approved_at ? -1 : 1);
  logChange(table, before, 'UPDATE', sent);
  return before;
}

// ------------------------------------------------------------ the answers

const CHANGING = ['gate', 'buys', 'runs', 'sales', 'cash', 'expenses', 'advances', 'orders', 'permits', 'payments'];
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
/** One month of one list, for looking further back. */
const monthOf = (_: unknown, { list = '', month = '' }: Record<string, string | undefined>) =>
  (lists()[list] || []).filter((r) => !r.deleted_at && (r.spent_on ?? dayKey(r.created_at ?? r.at)).startsWith(month));
const backup = () => ({ organizations: demo.me.orgs, tax_settings: [demo.data.tax], ...Object.fromEntries(Object.values(RECORDS).map(([table, list]) => [table, lists()[list] || []])) });

const asText = (photo: Blob) => new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsDataURL(photo); });
type Route = (sent: any, query: Record<string, string | undefined>, rest: string) => unknown;
const ROUTES: Record<string, Route> = {
  'GET me': () => demo.me,
  'GET sync': (_, { since }) => sync(since ? JSON.parse(since) : {}),
  'GET history': monthOf,
  'GET backup': backup,
  'GET photos': (_, __, path) => photoFile(demo.photos?.[path] || ''),
  'PUT photos': async (photo: Blob, _, path) => { demo.photos = { ...demo.photos, [path]: await asText(photo) }; return { path }; },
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
  if (method !== 'GET') saved.set(KEY, demo);
  return result instanceof Blob ? result : structuredClone(result);
};
