// The pieces of SQL that GET /api/sync is made of. $1 is always the company.
// Each table's own access rules still apply: someone who may not read a table gets an empty list.

/** The company's mills that this person may see. */
export const MILLS = `my_mills as materialized (select * from public.mills where org_id = $1 and deleted_at is null),
ids as materialized (select coalesce(array_agg(id), '{}') as mills from my_mills)`;

const OF_MILLS = 'mill_id = any ((select mills from ids)::uuid[])';
const OF_ORG = 'org_id = $1';
const RECENT = "created_at >= now() - interval '90 days'"; // enough for the 8-week calendar plus the 30 days each of its days looks back on
const KEPT = 'deleted_at is null';

/** Each part that changes: its table, whose rows, and which of them the first load takes. */
const PARTS = {
  gate: ['gate_visits', OF_MILLS, RECENT],
  buys: ['paddy_purchases', OF_MILLS, RECENT],
  runs: ['milling_runs', OF_MILLS, RECENT],
  sales: ['sales', OF_MILLS, RECENT],
  cash: ['cash_counts', OF_MILLS, RECENT],
  expenses: ['expenses', OF_MILLS, "spent_on >= (now() at time zone 'Asia/Jakarta')::date - 90"],
  orders: ['orders', OF_MILLS, `(closed_at is null or ${RECENT})`],
  advances: ['advances', OF_ORG, 'true'],
  permits: ['permits', OF_ORG, 'true'],
  payments: ['payments', OF_MILLS, `(${RECENT} or purchase_id in (select id from public.paddy_purchases where not paid) or sale_id in (select id from public.sales where not paid))`],
} as const;
type Part = keyof typeof PARTS;

/** The time a browser sent, in milliseconds, as a database time. */
const time = (ms: string) => `to_timestamp(${ms}::float8 / 1000)`;

const from = (part: Part) => `public.${PARTS[part][0]} where ${PARTS[part][1]}`;

/** The first load, or (with a time) what changed since then, hidden records too. It looks back one extra minute, to be safe. */
export function rows(part: Part, since: string | null): string {
  return `select * from ${from(part)} and ${since === null ? `${PARTS[part][2]} and ${KEPT}` : `updated_at >= ${time(since)} - interval '60 seconds'`}`;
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
  farmers: list(`select * from public.farmers where ${OF_ORG} and ${KEPT} order by name`),
  buyers: list(`select * from public.buyers where ${OF_ORG} and ${KEPT} order by name`),
  members: list(`select * from public.memberships where ${OF_ORG} order by created_at`),
  tax: `(select row_to_json(t) from public.tax_settings t where ${OF_ORG})`,
  stock: list(`select * from public.mill_stock where ${OF_MILLS} order by item`),
  machines: list(`select * from public.machines where ${OF_MILLS} and ${KEPT} order by created_at`),
  people: list(`select user_id, email, name from public.org_people where ${OF_ORG} order by user_id`),
  adj: list(`select * from public.stock_adjustments where ${OF_MILLS} and ${RECENT} and ${KEPT} order by id`),
  // What farmers still owe on advances: a purchase at a mill this person cannot see can change it, so it is read every time.
  advBal: list(`select * from public.advance_balance where ${OF_ORG} order by farmer_id`),
};

/** How much of each order was delivered. */
export const ORDER_STATUS = list(`select * from public.order_status where ${OF_MILLS} order by order_id`);
/** Sales per month, this year and last, for the tax sums. */
export const TURNOVER = list(`select month, total_rp, other_rp from public.monthly_turnover where ${OF_ORG} order by month`);

/** Who hid, paid, approved or changed what, newest first (only owners get any). New records are not listed, except a payment: each says who made it. */
const CHANGES = `select id, table_name, row_id, action, at, user_id, email, fields, changed, fix from public.activity
  where ${OF_ORG} and (action <> 'INSERT' or table_name = 'payments')`;
/** Those of the last 30 days. */
export const activity = (after: string | null) => list(`${CHANGES} and at >= now() - interval '30 days'${after === null ? '' : ` and id > ${after}::bigint`} order by id desc`);

/** One whole month of a list, for looking further back than what is on the phone. $2 is its first day, like 2026-06-01. */
const inMonth = (moment: string) => `${moment} >= $2::date::timestamp at time zone 'Asia/Jakarta' and ${moment} < ($2::date + interval '1 month') at time zone 'Asia/Jakarta'`;
const recorded = (part: Part) => list(`select * from ${from(part)} and ${KEPT} and ${inMonth('created_at')} order by id`);
export const MONTH = {
  buys: recorded('buys'), runs: recorded('runs'), sales: recorded('sales'),
  expenses: list(`select * from ${from('expenses')} and ${KEPT} and spent_on >= $2::date and spent_on < $2::date + interval '1 month' order by id`),
  activity: list(`${CHANGES} and ${inMonth('at')} order by id desc`),
};
