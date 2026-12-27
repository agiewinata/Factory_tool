// Looking further back than the 90 days that every phone keeps: one month of one list, asked from the server when someone picks it.
import { useEffect } from 'react';
import { api } from './api';
import { getBase, set, useBase, type OldRow } from './store';
import type { Id } from './types';

export type MonthList = 'buys' | 'runs' | 'sales' | 'expenses' | 'activity';
const keyOf = (org: Id | null, list: MonthList, month: string) => `${org}|${list}|${month}`;

/** The month as it was loaded: its rows, 'failed' without signal, or null while it is on its way. */
export const monthRows = (list: MonthList, month: string): OldRow[] | 'failed' | null => { const { S } = getBase(); return S.months[keyOf(S.orgId, list, month)] ?? null; };

async function load(org: Id, list: MonthList, month: string) {
  const got = await api<OldRow[]>('history', { query: { org, list, month } }).then((rows) => rows.map((r) => ({ ...r, _old: true })), () => 'failed' as const);
  set({ months: { ...getBase().S.months, [keyOf(org, list, month)]: got } });
}
/** Loads a month when it is picked, and gives what there is of it. No month: nothing. */
export function useMonth(list: MonthList, month: string): OldRow[] | 'failed' | null {
  const { S: { orgId } } = useBase();
  useEffect(() => { if (month && orgId) load(orgId, list, month); }, [orgId, list, month]);
  return month ? monthRows(list, month) : null;
}
/** A record of longer ago that was looked at, by its id. */
export const oldRecord = (id: Id) => Object.values(getBase().S.months).flatMap((rows) => (rows === 'failed' ? [] : rows)).find((r) => r.id === id);
