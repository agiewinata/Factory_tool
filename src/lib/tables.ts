// Every kind of record, once: its address, its list in the records of a company, and how much of it a phone keeps.
// A new one is a line here, its shape in types.ts, a route in src/app/api, a line in server/sync-parts.ts, and its rules in db/.
import type { OrgData } from './types';

/** How many days of records a phone keeps: enough for two months of profit, plus the 30 days that each of those days looks back on. */
export const KEEP_DAYS = 90;

interface Kind {
  /** /api/<route> */
  route: string;
  list: keyof OrgData;
  /** After the first time only the changes come down, and this many days of it stay (0: everything). Left out: the whole list comes every time. */
  days?: number;
  /** Written down with no signal it keeps its own time. The others go by a date of their own, or by the server's clock. */
  timed?: true;
}
export const TABLES = {
  gate_visits: { route: 'gate', list: 'gate', days: KEEP_DAYS, timed: true },
  paddy_purchases: { route: 'purchases', list: 'buys', days: KEEP_DAYS, timed: true },
  milling_runs: { route: 'milling', list: 'runs', days: KEEP_DAYS, timed: true },
  sales: { route: 'sales', list: 'sales', days: KEEP_DAYS, timed: true },
  quality_sheets: { route: 'quality', list: 'sheets', days: KEEP_DAYS, timed: true },
  stock_adjustments: { route: 'stock', list: 'adj', timed: true },
  farmers: { route: 'farmers', list: 'farmers' },
  buyers: { route: 'buyers', list: 'buyers' },
  expenses: { route: 'expenses', list: 'expenses', days: KEEP_DAYS },
  advances: { route: 'advances', list: 'advances', days: 0 },
  orders: { route: 'orders', list: 'orders', days: 0, timed: true },
  cash_counts: { route: 'cash', list: 'cash', days: KEEP_DAYS },
  debts: { route: 'debts', list: 'debts', days: 0 },
  toll_owners: { route: 'toll-owners', list: 'tollOwners' },
  toll_terms: { route: 'toll-terms', list: 'tollTerms', days: 0 },
  toll_lots: { route: 'toll-lots', list: 'tollLots', days: 0, timed: true },
  toll_runs: { route: 'toll-runs', list: 'tollRuns', days: 0, timed: true },
  toll_outs: { route: 'toll-outs', list: 'tollOuts', days: 0, timed: true },
  toll_fees: { route: 'toll-fees', list: 'tollFees', days: 0, timed: true },
  drying_loads: { route: 'drying', list: 'drying', days: 0, timed: true },
  plantings: { route: 'plantings', list: 'plantings', days: 0 },
  permits: { route: 'permits', list: 'permits', days: 0 },
  notices: { route: 'notices', list: 'notices', days: 0, timed: true },
  files: { route: 'files', list: 'files', days: 0 },
  imports: { route: 'import', list: 'imports', days: 0 },
  devices: { route: 'devices', list: 'devices' },
  machines: { route: 'machines', list: 'machines' },
  mills: { route: 'mills', list: 'mills' },
  memberships: { route: 'team', list: 'members' },
  tax_settings: { route: 'tax', list: 'tax' },
} as const satisfies Record<string, Kind>;

export type Table = keyof typeof TABLES;
type Changes = { [T in Table]: (typeof TABLES)[T] extends { days: number } ? (typeof TABLES)[T]['list'] : never }[Table];
/** What `list` of a company holds, for a table. */
export const kindOf = (table: Table): Kind => TABLES[table];
/** The lists where only the changes come down, and how many days of each stay. */
export const CHANGING = Object.fromEntries(Object.values<Kind>(TABLES).filter((k) => k.days !== undefined).map((k) => [k.list, k.days])) as Record<Changes, number>;
export type Changing = keyof typeof CHANGING;
