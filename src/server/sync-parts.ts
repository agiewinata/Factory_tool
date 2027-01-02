// The pieces of SQL that GET /api/sync is made of. $1 is always the company.
// Each table's own access rules still apply: someone who may not read a table gets an empty list.
import type { Changing, Table } from '@/lib/tables';

/** The company's mills that this person may see. */
export const MILLS = `my_mills as materialized (select * from public.my_mills where org_id = $1 and deleted_at is null),
ids as materialized (select coalesce(array_agg(id), '{}') as mills from my_mills)`;

export const OF_MILLS = 'mill_id = any ((select mills from ids)::uuid[])';
const OF_ORG = 'org_id = $1';
const RECENT = "created_at >= now() - interval '90 days'"; // enough for the 8-week calendar plus the 30 days each of its days looks back on
const KEPT = 'deleted_at is null';
/** Somebody else's paddy: every lot that is not finished, and the ones of the last 90 days. */
const OPEN_LOTS = `(settled_at is null and closed_at is null or ${RECENT})`;
const OF_LOTS = `lot_id in (select id from public.toll_lots where ${OF_MILLS} and ${OPEN_LOTS})`;

/** Each part that changes: its table, whose rows, and which of them the first load takes. */
const PARTS = {
  gate: ['gate_visits', OF_MILLS, RECENT],
  buys: ['paddy_purchases', OF_MILLS, RECENT],
  runs: ['milling_runs', OF_MILLS, RECENT],
  sales: ['sales', OF_MILLS, RECENT],
  cash: ['cash_counts', OF_MILLS, RECENT],
  expenses: ['expenses', OF_MILLS, "spent_on >= (now() at time zone 'Asia/Jakarta')::date - 90"],
  orders: ['my_orders', OF_MILLS, `(closed_at is null or ${RECENT})`],
  advances: ['advances', OF_MILLS, 'true'],
  permits: ['permits', OF_ORG, 'true'],
  notices: ['notices', OF_MILLS, `(done_at is null or ${RECENT})`],
  files: ['files', OF_ORG, 'true'],
  sheets: ['quality_sheets', OF_MILLS, RECENT],
  tollTerms: ['toll_terms', OF_MILLS, 'true'],
  tollLots: ['toll_lots', OF_MILLS, OPEN_LOTS],
  tollRuns: ['toll_runs', OF_MILLS, OF_LOTS],
  tollOuts: ['toll_outs', OF_MILLS, OF_LOTS],
  tollFees: ['toll_fees', OF_MILLS, OF_LOTS],
  drying: ['drying_loads', OF_MILLS, `(done_at is null or ${RECENT})`],
  plantings: ['plantings', OF_MILLS, `(closed_at is null or ${RECENT})`],
  debts: ['debts', OF_MILLS, `(not paid or ${RECENT})`],
  imports: ['imports', OF_MILLS, 'true'],
} as const satisfies Record<Changing, readonly [table: Table | 'my_orders', whose: string, which: string]>;
type Part = Changing;
export const CHANGING = Object.keys(PARTS) as Part[];

/** The time a browser sent, in milliseconds, as a database time. */
const time = (ms: string) => `to_timestamp(${ms}::float8 / 1000)`;

const from = (part: Part) => `public.${PARTS[part][0]} where ${PARTS[part][1]}`;

/** The first load, or (with a time) what changed since then, hidden records too. It looks back one extra minute, to be safe. */
export function rows(part: Part, since: string | null): string {
  return `select * from ${from(part)} and ${since === null ? `${PARTS[part][2]}${part === 'tollTerms' ? '' : ` and ${KEPT}`}` : `updated_at >= ${time(since)} - interval '60 seconds'`}`;
}
/** Is there anything the browser does not have yet? (It rounds times down to whole milliseconds.) */
export const isNewer = (part: Part, since: string) => `exists (select from ${from(part)} and updated_at >= ${time(since)} + interval '1 millisecond')`;
/** Everything that is still to be paid, however old, so an old debt is never forgotten. */
export const owed = (part: 'buys' | 'sales') => list(`select * from ${from(part)} and not paid and ${KEPT} order by id`);

/** Rows as a JSON list; [] when there are none. */
export const list = (query: string) => `(select coalesce(json_agg(r), '[]') from (${query}) r)`;
/** The value only when the condition holds, else null (null tells the browser: keep what you have). */
export const when = (condition: string, value: string) => `case when ${condition} then ${value} end`;

/** Small lists that always come whole. */
export const WHOLE = {
  mills: list('select * from my_mills order by created_at'),
  farmers: list(`select * from public.my_farmers where ${OF_MILLS} and ${KEPT} order by name`),
  // Whoever sees orders gets the names; the rest of a buyer only comes along for whoever may read buyers.
  buyers: list(`select n.*, b.kind, b.phone, b.created_at, b.limit_rp, b.pay_days, b.reminded_at from (select * from public.buyer_names where ${OF_MILLS}) n left join public.buyers b using (id) order by name`),
  members: list(`select * from public.memberships where ${OF_ORG} order by created_at`),
  tax: `(select row_to_json(t) from public.tax_settings t where ${OF_ORG})`,
  stock: list(`select * from public.mill_stock where ${OF_MILLS} order by item`),
  riceToday: list(`select * from public.rice_today where ${OF_MILLS} order by created_at`), // only for a gate clerk, who may not read the milling results
  machines: list(`select * from public.machines where ${OF_MILLS} and ${KEPT} order by created_at`),
  tollOwners: list(`select * from public.my_toll_owners where ${OF_MILLS} and ${KEPT} order by name`),
  devices: list(`select * from public.devices where ${OF_MILLS} and ${KEPT} order by created_at`),
  people: list(`select user_id, email from public.org_people where ${OF_ORG} order by user_id`),
  adj: list(`select * from public.stock_adjustments where ${OF_MILLS} and ${RECENT} and ${KEPT} order by id`),
  advBal: list(`select * from public.advance_balance where ${OF_MILLS} order by farmer_id`), // what farmers still owe on advances
};

/** How much of each order was delivered. */
export const ORDER_STATUS = list(`select * from public.order_status where ${OF_MILLS} order by order_id`);
/** Sales per month of each mill, this year and last, for the tax sums. */
export const TURNOVER = list(`select mill_id, month, total_rp, other_rp from public.monthly_turnover where ${OF_MILLS} order by month, mill_id`);
/** What each farmer ever sold, for the farmers page. */
export const SOLD = list(`select farmer_id, count(*)::int as loads, sum(net_kg) as kg, sum(total_rp) as rp, max(created_at) as last_at
  from public.paddy_purchases where ${OF_MILLS} and ${KEPT} group by farmer_id order by farmer_id`);
/** The first year with records, for the pages that go back in time. */
export const FIRST_YEAR = `(select min(extract(year from first at time zone 'Asia/Jakarta'))::int from my_mills m, lateral (
  (select created_at as first from public.milling_runs where mill_id = m.id order by created_at limit 1) union all
  (select created_at from public.paddy_purchases where mill_id = m.id order by created_at limit 1)) x)`;

/** Who hid, paid, approved or changed what in the last 30 days, newest first (only owners get any). New records are not listed: each says who made it. */
export const activity = (after: string | null) => list(`select id, table_name, row_id, action, at, user_id, email, fields, changed from public.activity
  where ${OF_ORG} and action <> 'INSERT' and at >= now() - interval '30 days'${after === null ? '' : ` and id > ${after}::bigint`} order by id desc`);
