// Everything one company needs on screen, in a single question to the database (GET /api/sync).
// The first time that is the last 90 days; after that only what changed since the browser last asked.
import { badRequest } from './errors';
import { readJson } from './db';
import * as sql from './sync-parts';
import type { Changing } from '@/lib/tables';

/** The parts that come as "only what changed": the browser sends the newest change time it has of each. The big ones also come in pages. */
const PAGED = ['gate', 'buys', 'runs', 'sales'] as const;
type Part = Changing;
type Paged = (typeof PAGED)[number];
const SMALL = sql.CHANGING.filter((part) => !(PAGED as readonly Part[]).includes(part));
/** A name in the answer, and the SQL that fills it. */
type Piece = [string, string];
const PAGE = 3000;

function parse(text: string | null, name: string): Record<string, unknown> {
  if (!text) return {};
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch { /* said below */ }
  throw badRequest(`${name} is not right`);
}
function number(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 8e15) throw badRequest('since is not right');
  return value;
}
function id(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)) throw badRequest('more is not right');
  return value;
}

/** Builds the question. The SQL is put together from the fixed pieces in sync-parts.ts; what was sent only ever goes in as a value. */
export function syncQuery(org: string, sinceText: string | null, moreText: string | null): { text: string; values: unknown[] } {
  const since = parse(sinceText, 'since'), more = parse(moreText, 'more');
  const times = Object.fromEntries(sql.CHANGING.map((part) => [part, number(since[part])])) as Record<Part, number | null>;
  const lasts = Object.fromEntries(PAGED.map((part) => [part, id(more[part])])) as Record<Paged, string | null>;
  const values: unknown[] = [org];
  const value = (v: unknown) => `$${values.push(v)}`;
  const at = (part: Part) => (times[part] === null ? null : value(times[part]));

  // One page of a big table, and the last id of a full page: the browser asks on from there.
  const page = (part: Paged) => `${part} as materialized (${sql.rows(part, at(part))}${lasts[part] === null ? '' : ` and id > ${value(lasts[part])}`} order by id limit ${PAGE})`;
  const answer = (part: Paged): Piece => [part, sql.list(`select * from ${part}`)];
  const next = (parts: readonly Paged[]): Piece =>
    ['more', `json_strip_nulls(json_build_object(${parts.map((p) => `'${p}', (select id from ${p} offset ${PAGE - 1} limit 1)`).join(', ')}))`];
  const ask = (parts: readonly Paged[], pieces: Piece[]) => ({ text: build(parts.map(page), [...pieces, ...parts.map(answer), next(parts)]), values });

  if (moreText) return ask(PAGED.filter((part) => lasts[part] !== null), []);

  const isNewer = (part: Part) => (times[part] === null ? 'true' : sql.isNewer(part, at(part)!));
  return ask(PAGED, [
    ...Object.entries(sql.WHOLE),
    ['activity', sql.activity(since.activity == null ? null : value(number(since.activity)))],
    ...SMALL.map((part): Piece => [part, sql.list(`${sql.rows(part, at(part))} order by id`)]),
    ['orderStatus', sql.when(`${isNewer('orders')} or ${isNewer('sales')}`, sql.ORDER_STATUS)],
    ['turnover', sql.when(['sales', 'tollRuns', 'tollLots'].map((part) => isNewer(part as Part)).join(' or '), sql.TURNOVER)],
    ['sold', sql.when(isNewer('buys'), sql.SOLD)],
    ['firstYear', sql.FIRST_YEAR],
    ['owedBuys', times.buys === null ? sql.owed('buys') : 'null::json'],
    ['owedSales', times.sales === null ? sql.owed('sales') : 'null::json'],
  ]);
}

const build = (pages: string[], pieces: Piece[]) =>
  `with ${[sql.MILLS, ...pages].join(',\n')}\nselect json_build_object(\n${pieces.map(([name, text]) => `'${name}', ${text}`).join(',\n')}\n)::text as json`;

export function sync(userId: string, org: string, query: URLSearchParams): Promise<string> {
  const { text, values } = syncQuery(org, query.get('since'), query.get('more'));
  return readJson(userId, text, values);
}
