// Older numbers that the browser only asks for when a page needs them: a year of totals, and the records of a year.
// Every table's own access rules apply, so someone who may not read the sales gets totals without them.
import { readJson } from './db';
import { badRequest } from './errors';
import { list, MILLS, OF_MILLS } from './sync-parts';

const JAKARTA = "at time zone 'Asia/Jakarta'";
function yearFrom(query: URLSearchParams): number {
  const year = Number(query.get('year'));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw badRequest('year is not right');
  return year;
}
/** The records of year $2 by the time in this column, in Jakarta. */
const inYear = (column: string) => `${column} >= make_timestamptz($2, 1, 1, 0, 0, 0, 'Asia/Jakarta') and ${column} < make_timestamptz($2 + 1, 1, 1, 0, 0, 0, 'Asia/Jakarta')`;
const dayInYear = (column: string) => `${column} between make_date($2, 1, 1) and make_date($2, 12, 31)`;
/** For numbers that go to the browser as they are. */
const sum = (what: string, name: string, only = '') => `sum(${what})${only && ` filter (where ${only})`}::float8 as "${name}"`;

/** What each day needs, the same totals as in lib/model/daily.ts. Each piece: its table, its day, what is added up, and which records. */
const DAYS = {
  bought: ['paddy_purchases', `(created_at ${JAKARTA})::date`, [sum('net_kg', 'buyKg'), sum('net_kg * price_per_kg', 'buyRp')], inYear('created_at')],
  milled: ['milling_runs', `(created_at ${JAKARTA})::date`, [sum('paddy_kg', 'paddyKg'), sum('rice_kg', 'riceKg')], inYear('created_at')],
  sold: ['sales', `(created_at ${JAKARTA})::date`, [sum('kg', 'saleKg', "item = 'rice'"), sum('kg * price_per_kg', 'saleRp', "item = 'rice'"), sum('kg * price_per_kg', 'otherRp', "item <> 'rice'")], inYear('created_at')],
  spent: ['expenses', 'spent_on', [sum('amount_rp', 'costRp')], `approved_at is not null and ${dayInYear('spent_on')}`],
  toll: ['toll_results', `(created_at ${JAKARTA})::date`, [sum('paddy_kg', 'tollPaddyKg'), sum('rice_kg', 'tollRiceKg'), sum('fee_rp', 'tollRp'), sum('kept_kg', 'tollKeptKg'), sum('rice_kg', 'tollExtraKg', "extras = 'mill'")], inYear('created_at')],
} as const;
/** Money that really came in or went out, per month: a sale counts in the month it was paid. */
const month = (day: string) => `extract(month from ${day})::int`;
const MONEY = {
  sold: ['sales', month(`paid_at ${JAKARTA}`), [sum('total_rp', 'sales')], `paid and ${inYear('paid_at')}`],
  bought: ['paddy_purchases', month(`paid_at ${JAKARTA}`), [sum('total_rp - advance_rp', 'paddy')], `paid and ${inYear('paid_at')}`],
  spent: ['expenses', month('spent_on'), [sum('amount_rp', 'expenses')], `approved_at is not null and ${dayInYear('spent_on')}`],
  lent: ['advances', month('given_on'), [sum('amount_rp', 'advances', "kind = 'give'"), sum('amount_rp', 'repaid', "kind = 'repay'")], `approved_at is not null and import_id is null and ${dayInYear('given_on')}`],
  fees: ['toll_fees', month(`paid_at ${JAKARTA}`), [sum('amount_rp', 'toll')], inYear('paid_at')],
  old: ['debts', month(`paid_at ${JAKARTA}`), [sum('amount_rp', 'oldIn', 'buyer_id is not null'), sum('amount_rp', 'oldOut', 'farmer_id is not null')], `paid and ${inYear('paid_at')}`],
} as const;
type Pieces = Record<string, readonly [table: string, when: string, sums: readonly string[], which: string]>;

/** The pieces next to each other: one row for each mill and day (or month), without the numbers that are not there. */
function together(pieces: Pieces, name: string) {
  const parts = Object.entries(pieces).map(([part, [table, when, sums, which]], i) => {
    const rows = `(select mill_id, ${when} as ${name}, ${sums.join(', ')} from public.${table} where ${OF_MILLS} and deleted_at is null and ${which} group by 1, 2) ${part}`;
    return i ? `full join ${rows} using (mill_id, ${name})` : rows;
  });
  return `(select coalesce(json_agg(json_strip_nulls(row_to_json(r))), '[]') from (select * from ${parts.join('\n')} order by 1, 2) r)`;
}
const COSTS = list(`select mill_id, ${month('spent_on')} as month, kind, sum(amount_rp)::float8 as rp from public.expenses
  where ${OF_MILLS} and deleted_at is null and approved_at is not null and ${dayInYear('spent_on')} group by 1, 2, 3 order by 1, 2, 3`);
const YEAR = `with ${MILLS} select json_build_object('year', $2::int, 'days', ${together(DAYS, 'day')}, 'costs', ${COSTS}, 'money', ${together(MONEY, 'month')})::text as json`;

/** GET /api/books?org=..&year=2026 */
export const books = (userId: string, org: string, query: URLSearchParams): Promise<string> => readJson(userId, YEAR, [org, yearFrom(query)]);

const KINDS: Record<string, string> = { buys: 'paddy_purchases', runs: 'milling_runs', sales: 'sales' };
const PAGE = 3000;

/** GET /api/history?mill=..&kind=buys&year=2025: in pages, `more` is where the next one starts. */
export function history(userId: string, mill: string, query: URLSearchParams): Promise<string> {
  const table = KINDS[query.get('kind') ?? ''], year = yearFrom(query), from = Number(query.get('from') ?? 0);
  if (!table) throw badRequest('kind is not right');
  if (!Number.isSafeInteger(from) || from < 0) throw badRequest('from is not right');
  return readJson(userId,
    `with page as (select * from public.${table} where mill_id = $1 and ${inYear('created_at')} and deleted_at is null order by created_at desc, id limit ${PAGE} offset $3)
     select json_build_object('rows', ${list('select * from page')}, 'more', case when (select count(*) from page) = ${PAGE} then $3::int + ${PAGE} end)::text as json`, [mill, year, from]);
}
