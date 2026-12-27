// Who changed what: telling a real delete from a record that was corrected or brought back.
import type { Activity, Id, OrgData } from '../types';

const LISTS = { paddy_purchases: 'buys', milling_runs: 'runs', sales: 'sales', expenses: 'expenses' } as const;

/** For a deleted record: the right one that was written down in its place, if there is one. */
export function fixOf(data: OrgData, a: Activity): Record<string, any> | null {
  const list = LISTS[a.table_name as keyof typeof LISTS];
  if (!list || !a.changed?.includes('deleted_at')) return null;
  return (data[list] as { replaces?: Id | null }[]).find((r) => r.replaces === a.row_id) ?? a.fix ?? null;
}
/** Was something really deleted here? Not corrected, and not brought back. */
export const isDelete = (data: OrgData, a: Activity) => !!a.changed?.includes('deleted_at') && a.fields?.deleted_at !== null && !fixOf(data, a);
