// One mill out of a company: every page shows the records of the mill that is open, and nothing of the others.
import type { Id, OrgData } from '../types';
import type { Hideable } from './basics.ts';

const LISTS = ['farmers', 'buyers', 'members', 'stock', 'machines', 'expenses', 'advances', 'advBal', 'orders', 'orderStatus', 'cash', 'adj', 'permits', 'notices',
  'gate', 'buys', 'runs', 'sales', 'riceToday', 'owedBuys', 'owedSales',
  'tollOwners', 'tollTerms', 'tollLots', 'tollRuns', 'tollOuts', 'tollFees', 'sheets', 'devices', 'drying', 'plantings', 'debts', 'imports'] as const satisfies (keyof OrgData)[];

/** The same data with only what belongs to this mill, or to the company as a whole (like some permits). The tax and its sales per month stay whole. */
export function ofMill(data: OrgData, mill: Id | null): OrgData {
  const here = (r: Hideable & { mill_id?: Id | null }) => r.mill_id == null || r.mill_id === mill;
  const own = LISTS.map((key) => [key, ((data[key] ?? []) as { mill_id?: Id | null }[]).filter(here)]);
  return {
    ...data, ...Object.fromEntries(own), mills: data.mills.filter((m) => m.id === mill),
    activity: (data.activity ?? []).filter((a) => here({ mill_id: a.table_name === 'mills' ? a.row_id : a.fields?.mill_id })),
  };
}
