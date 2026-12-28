// Who changed what: telling a real delete from a record that was put right.
import type { Activity, Id, MillingRun, OrgData, Purchase, Sale } from '../types';

export type Fixed = (Partial<Purchase> & Partial<MillingRun> & Partial<Sale>) & { id: Id };
const LISTS = { paddy_purchases: 'buys', milling_runs: 'runs', sales: 'sales' } as const;

/** For a deleted record: the right one that took its place, if there is one. */
export function fixOf(data: OrgData, a: Activity): Fixed | undefined {
  const list = LISTS[a.table_name as keyof typeof LISTS];
  return list && a.changed?.includes('deleted_at') ? (data[list] as { id: Id; replaces?: Id | null }[]).find((r) => r.replaces === a.row_id) : undefined;
}
export const isDelete = (data: OrgData, a: Activity) => !!a.changed?.includes('deleted_at') && !fixOf(data, a);
