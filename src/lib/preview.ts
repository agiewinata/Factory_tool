// The demo (npm run demo): the app with three sample mills and no server. It gets the same requests as the real API and answers them
// from this browser, the way the database would. What someone records stays in this browser only.
// None of this is in the real app: it is only loaded when NEXT_PUBLIC_PREVIEW is set.
import { PREVIEW, problem, type Answerer, type Ask } from './api';
import { dayKey, daysBetween } from './model/time.ts';
import { photoFile, photoText } from './outbox';
import { booksOf, soldBy, turnoverOf } from './preview-books';
import { dryerSince, pretendKey, scaleNow } from './preview-devices';
import { RECORDS, recordsOf, type Moment } from './preview-records';
import type { Row } from './preview-rules';
import { plantSample, type Sample } from './preview-seed';
import { forgetCompanies, saved } from './storage';
import { CHANGING, KEEP_DAYS, TABLES } from './tables';
import type { Id, Me } from './types';

const DAY = 86400000;
const KEY = 'giling:demo';
/** Change this when the sample changes, so nobody keeps an old one. */
const VERSION = 'three-mills-3';

let demo: Sample;
let records: ReturnType<typeof recordsOf>;
/** Now and the owner, except while things from earlier are put back. */
let then: string | null = null;
const moment = (): Moment => ({ at: then ?? new Date().toISOString(), who: { user_id: 'demo-owner', email: demo.me.user.email } });
const lists = () => demo.data as unknown as Record<string, Row[]>;

// ------------------------------------------------------------ remembering what was done

/** Something that was recorded or changed in the demo. */
interface Done { at: string; path: string; method: string; query: Record<string, string | undefined>; body: any }
/** The sample itself is made again each time, so only its moment and what was done in it have to be kept. */
let past: { version: string; from: number; done: Done[] };

const DATES = new Set(['spent_on', 'given_on', 'due_on', 'last_service_on', 'issued_on', 'expires_on', 'since_on', 'planted_on', 'harvest_on']);
/** Moves every date by whole days, but never past now. */
function shift(v: any, days: number, now: string, key = ''): any {
  if (!days) return v;
  if (Array.isArray(v)) return v.map((x) => shift(x, days, now));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, days, now, k)]));
  if (typeof v !== 'string') return v;
  if (DATES.has(key)) return new Date(Date.parse(v.slice(0, 10) + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10);
  if (!/(^at|_at|^since)$/.test(key)) return v;
  const moved = new Date(Date.parse(v) + days * DAY).toISOString();
  return moved > now ? now : moved;
}
/** How many days ago the sample was made. */
const age = () => daysBetween(dayKey(past.from), dayKey(Date.now()));

/** Opens the demo: the sample mills, which worked until this very moment, and what was done in the demo before. A later day moves all of it along, so today is never empty. */
export async function seed(): Promise<Me> {
  forgetCompanies();
  const last = saved.get<typeof past | null>(KEY, null);
  past = last?.version === VERSION ? last : { version: VERSION, from: Date.now(), done: [] };
  plantSample(past.from, (sample) => { demo = sample; records = recordsOf(sample); }, ({ at, table, id, row, change }, who) => {
    if (table === 'tax_settings') Object.assign(demo.data.tax!, row);
    else if (change) records.change(TABLES[table].route, id, row, { at, who });
    else records.add(TABLES[table].route, row, { at, who });
  });
  for (const { at, path, ...ask } of past.done) { then = at; await run(path, ask as Ask); }
  then = null;
  const days = age();
  if (days) {
    demo.data = shift(demo.data, days, new Date().toISOString());
    records = recordsOf(demo);
  }
  return demo.me;
}
/** Kept as if it was done on the day the sample was made. */
function remember(done: Omit<Done, 'at'>) {
  past.done.push({ ...shift(done, -age(), new Date().toISOString()), at: new Date(Date.now() - age() * DAY).toISOString() });
  saved.set(KEY, past);
}

// ------------------------------------------------------------ the answers

const there = (r: Row) => !r.deleted_at;

/** The last months, or (with `since`) only the records that changed, like GET /api/sync. */
function sync(since: Record<string, number> = {}): Row {
  const all = lists(), oldest = new Date(Date.now() - KEEP_DAYS * DAY).toISOString();
  const rows = (key: string) => all[key].filter((r) => (since[key] ? Date.parse(r.updated_at) >= since[key] - 60000 : there(r)) && !(CHANGING[key as keyof typeof CHANGING] && r.created_at < oldest));
  return {
    ...demo.data, more: {},
    ...Object.fromEntries(['mills', 'farmers', 'buyers', 'machines', 'adj', 'tollOwners', 'devices'].map((key) => [key, all[key].filter(there)])),
    ...Object.fromEntries(Object.keys(CHANGING).map((key) => [key, rows(key)])),
    // The scale and the sensor of the sample send numbers all the time. One that somebody adds here never did.
    devices: all.devices.filter(there).map((d) => ({ ...d, seen_at: d.created_at < new Date(past.from).toISOString() ? new Date(Math.floor(Date.now() / 60000) * 60000).toISOString() : null })),
    activity: demo.data.activity.filter((a) => a.id > (since.activity || 0)),
    owedBuys: all.buys.filter((r) => there(r) && !r.paid), owedSales: all.sales.filter((r) => there(r) && !r.paid),
    turnover: turnoverOf(demo.data), sold: soldBy(demo.data), firstYear: Number(demo.data.mills[0].created_at.slice(0, 4)),
  };
}
const backup = () => ({ organizations: demo.me.orgs, tax_settings: [demo.data.tax], ...Object.fromEntries(Object.entries(TABLES).filter(([table]) => table !== 'tax_settings').map(([table, { list }]) => [table, lists()[list]])) });
const history = ({ mill, kind, year }: Ask['query'] & {}) => ({
  rows: lists()[kind!].filter((r) => there(r) && r.mill_id === mill && dayKey(r.created_at).startsWith(year!)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)), more: null,
});
/** A document or photo that was added, or the paper of a sample permit. */
const blobOf = (place: string) => photoFile(demo.blobs[place] ?? PAPER);
const PAPER = `data:application/pdf;base64,${btoa('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 300]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj 4 0 obj<</Length 62>>stream\nBT /F 20 Tf 40 220 Td (Contoh dokumen izin usaha) Tj ET      \nendstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj trailer<</Root 1 0 R>>\n%%EOF')}`;

/** The rows of an old file: added as if each was typed, with the import they came in with. */
const IN_IMPORT = { farmers: 'farmers', buyers: 'buyers', advances: 'advances', debts: 'debts', stock: 'stock' };
function importFile({ id, mill_id, name, ...parts }: Row): Row {
  const sizes = Object.fromEntries(Object.entries(parts).map(([part, rows]) => [part, rows.length]));
  for (const [part, route] of Object.entries(IN_IMPORT)) for (const row of parts[part] ?? []) records.add(route, { ...row, mill_id, import_id: id, ...(part === 'advances' ? { kind: 'give', how: 'transfer', given_on: dayKey(moment().at) } : {}) }, moment());
  return records.add('import', { id, mill_id, name, counts: { farmers: sizes.farmers ?? 0, buyers: sizes.buyers ?? 0, debts: (sizes.advances ?? 0) + (sizes.debts ?? 0), stock: sizes.stock ?? 0 } }, moment());
}
/** Takes its rows back, except what was used since. */
function undoImport(id: Id) {
  const { data } = demo, used = new Set([...data.buys, ...data.runs, ...data.gate, ...data.plantings].map((r) => r.farmer_id).concat([...data.sales, ...data.orders].map((r) => r.buyer_id)));
  const keeps = (r: Row) => r.paid || used.has(r.id) || used.has(r.farmer_id);
  for (const route of Object.values(IN_IMPORT)) for (const r of lists()[route === 'stock' ? 'adj' : route]) if (r.import_id === id && !r.deleted_at && !keeps(r)) records.change(route, r.id, { deleted_at: moment().at }, moment());
}

type Route = (sent: any, query: Record<string, string | undefined>, rest: string) => unknown;
const ROUTES: Record<string, Route> = {
  'GET me': () => demo.me,
  'GET sync': (_, { since }) => sync(since ? JSON.parse(since) : {}),
  'GET books': (_, { year }) => booksOf(demo.data, Number(year)),
  'GET history': (_, query) => history(query),
  'GET backup': backup,
  'GET photos': (_, __, path) => blobOf(path),
  'GET files': (_, __, id) => blobOf(id),
  'PUT photos': (data: string, _, path) => { demo.blobs[path] = data; return { path }; },
  'PUT files': (data: string, { org, permit, notice, sheet, name }, id) => {
    demo.blobs[id] = data;
    return records.add('files', { id, org_id: org, permit_id: permit ?? null, notice_id: notice ?? null, sheet_id: sheet ?? null, name, type: data.slice(5, data.indexOf(';')), size: Math.round(data.length * 0.75) }, moment());
  },
  'GET readings': (_, { mill, device, since, for: what }) => (device ? dryerSince(demo.data, device, since!) : scaleNow(demo.data, mill!, what === 'empty')),
  'POST devices': (sent, _, rest) => (rest.endsWith('/key') ? { key: pretendKey() } : records.add('devices', sent, moment())),
  'POST import': (sent) => importFile(sent),
  'PATCH import': (sent, { id }) => { undoImport(id!); return records.change('import', id!, sent, moment()); },
  'PATCH tax': (sent) => Object.assign(demo.data.tax!, sent),
  'DELETE team': (_, { id }) => { demo.data.members = demo.data.members.filter((m) => m.id !== id); return { id }; },
  'GET auth': () => ({ user: { ...demo.me.user, twoFactorEnabled: false } }),
};
const forRecords: Record<string, (name: string) => Route> = {
  POST: (name) => (sent) => (Array.isArray(sent) ? sent.map((row) => records.add(name, row, moment())) : records.add(name, sent, moment())),
  PATCH: (name) => (sent, { id }) => records.change(name, id as Id, sent, moment()),
};
function run(path: string, { method = 'GET', query = {}, body }: Ask): unknown {
  const [name, ...rest] = path.split('/');
  const route = ROUTES[`${method} ${name}`] ?? (RECORDS.has(name) && forRecords[method]?.(name));
  if (!PREVIEW || !route) throw problem(0); // needs the real server, like making another company
  return route(body, query, rest.join('/'));
}

/** Files as text and every record with an id, so it can be kept and done again. */
async function keepable(body: any): Promise<any> {
  if (body instanceof Blob) return photoText(body);
  const named = (row: Row) => ({ id: crypto.randomUUID(), ...row });
  return Array.isArray(body) ? body.map(named) : named(body ?? {});
}
export const answer: Answerer = async (path: string, ask: Ask) => {
  const { method = 'GET', query = {} } = ask, reading = method === 'GET';
  const body = reading ? undefined : method === 'PATCH' || method === 'DELETE' ? ask.body : await keepable(ask.body);
  const result = await run(path, { method, query, body });
  if (!reading) remember({ path, method, query, body });
  return result instanceof Blob ? result : structuredClone(result);
};
