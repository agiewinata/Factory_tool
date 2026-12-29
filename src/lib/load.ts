// Loading a company's records. The first time everything comes down; after that only what changed (GET /api/sync).
import { api } from './api';
import { KEEP_DAYS } from './model/daily.ts';
import { saveCompany } from './storage';
import { mergeRows, newestChange } from './sync';
import type { Books, Id, OrgData } from './types';

const DAY = 86400000;
const FULL_EVERY = 15 * 60000; // download everything again now and then, to be safe

/** The lists where only the changes come down, and how many days of each stay on the phone (0: everything). */
const CHANGING = { gate: KEEP_DAYS, buys: KEEP_DAYS, runs: KEEP_DAYS, sales: KEEP_DAYS, cash: KEEP_DAYS, expenses: KEEP_DAYS, advances: 0, orders: 0, permits: 0, notices: 0, files: 0 };
type Changing = keyof typeof CHANGING;
const LISTS = Object.keys(CHANGING) as Changing[];
/** Unpaid purchases and sales stay whatever their age, so an old debt is never forgotten. */
const OWED = { owedBuys: 'buys', owedSales: 'sales' } as const;

type Row = any;
/** What the server sends. Null means: nothing new, keep what you have. */
type Answer = Omit<OrgData, 'orgId' | 'older'> & { more: Partial<Record<Changing, Id>> };

/** One answer of the server. Long lists come in pages, so it asks on until everything is there. */
async function download(org: Id, since?: string): Promise<Answer> {
  const got = await api<Answer>('sync', { query: { org, since } });
  for (let { more } = got; Object.keys(more).length;) {
    const next = await api<Answer>('sync', { query: { org, since, more: JSON.stringify(more) } });
    for (const key of Object.keys(more) as Changing[]) (got[key] as Row[]).push(...next[key]);
    more = next.more;
  }
  return got;
}

/** The newest change this phone has of each list: the server then sends only what is newer. */
const newest = (have: OrgData) => ({
  ...Object.fromEntries(LISTS.map((key) => [key, newestChange(have[key] as Row[])]).filter(([, time]) => time !== null)) as Partial<Record<Changing, number>>,
  ...(have.activity?.length ? { activity: have.activity[0].id } : {}),
});
const sameMills = (a: OrgData, b: Answer) => a.mills.length === b.mills.length && a.mills.every((m, i) => m.id === b.mills[i].id);

/** Puts the changes into what we have. A list the server was not asked the changes of came down in full. */
function merge(have: OrgData, got: Answer, since: Partial<Record<Changing, number>>, now: number): Answer {
  const lists = LISTS.filter((key) => since[key] !== undefined).map((key) => [key, mergeRows<Row>(have[key], got[key], CHANGING[key] && now - CHANGING[key] * DAY)]);
  const owed = Object.entries(OWED).filter(([key]) => !got[key as keyof typeof OWED])
    .map(([key, list]) => [key, mergeRows<Row>(have[key as keyof typeof OWED], got[list], 0).filter((r) => !r.paid)]);
  const merged: Answer = { ...got, ...Object.fromEntries(lists), ...Object.fromEntries(owed) };
  // What is finished goes once it is old: closed orders, and warnings and reports that were done.
  const open = (r: { created_at: string }, done?: string | null) => !done || Date.parse(r.created_at) >= now - KEEP_DAYS * DAY;
  return {
    ...merged,
    orders: merged.orders.filter((o) => open(o, o.closed_at)), notices: merged.notices.filter((r) => open(r, r.done_at)),
    activity: [...got.activity, ...(have.activity || [])].filter((a) => Date.parse(a.at) >= now - 30 * DAY),
    orderStatus: got.orderStatus ?? have.orderStatus,
    turnover: got.turnover ?? have.turnover,
    sold: got.sold ?? have.sold,
  };
}

/** Everything one company needs on screen, saved on the phone too. With `have` (the last copy) only the changes come down. */
export async function loadOrg(orgId: Id, have: OrgData | null = null): Promise<OrgData> {
  const now = Date.now();
  const changesOnly = have?.orgId === orgId && have.fullAt && now - have.fullAt < FULL_EVERY;
  const since = changesOnly ? newest(have) : null;
  let got = await download(orgId, since ? JSON.stringify(since) : undefined);
  // A mill came or went (or this person's job changed): the changes alone would miss its older records.
  const usable = since && sameMills(have!, got);
  if (since && !usable) got = await download(orgId);
  const { more, ...lists } = usable ? merge(have!, got, since, now) : got;
  const data: OrgData = { orgId, at: now, fullAt: usable ? have!.fullAt : now, ...lists };
  saveCompany(data);
  return data;
}

/** Do two copies of a company's data hold the same records? */
export function sameData(a: OrgData | null, b: OrgData | null): boolean {
  if (!a || !b) return false;
  const records = ({ at, fullAt, ...rest }: OrgData) => JSON.stringify(rest);
  return records(a) === records(b);
}

/** Every record of a company, deleted ones too, for the owner's backup file. Always read fresh, so the file is complete. */
export const loadBackup = (org: Id): Promise<Record<string, Row[]>> => api('backup', { query: { org } });

// ------------------------------------------------------------ older numbers, only when a page asks for them

/** A year of totals, for the profit calendar and the accounting page. */
export const loadBooks = (org: Id, year: number): Promise<Books> => api('books', { query: { org, year: String(year) } });

/** Every purchase, milling result or sale of a mill in one year. Long lists come in pages. */
export async function loadHistory(mill: Id, kind: 'buys' | 'runs' | 'sales', year: number): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from: number | null = 0; from !== null;) {
    const page: { rows: Row[]; more: number | null } = await api('history', { query: { mill, kind, year: String(year), from: String(from) } });
    rows.push(...page.rows);
    from = page.more;
  }
  return rows;
}
