// Numbers from before the 90 days that a phone keeps. They are only fetched when a page asks for them: a year of totals for the
// profit calendar and the accounting page, and a year of records for the history page. They stay as long as the app is open.
import { useEffect, useMemo, useState } from 'react';
import { loadBooks, loadHistory } from './load';
import { addDays, dayKey, KEEP_DAYS, yearsFor, type HistoryKind } from './model';
import { getBase, set, useApp, type Older, type State } from './store';
import type { Id, OrgData } from './types';

const FRESH = 15 * 60000;
const thisYear = () => Number(dayKey(Date.now()).slice(0, 4));
/** Good enough to show without asking again. This year's numbers also change with every new record. */
const isFresh = (S: State, older: Older<unknown> | undefined, year: number) =>
  !!older && Date.now() - older.at < FRESH && (year < thisYear() || older.of === S.data);

const loading = new Map<string, Promise<void>>();
/** Fetches something once, however many parts of a page ask for it, and keeps it under `key`. */
function fetchOnce<K extends 'books' | 'years'>(where: K, key: string | number, load: () => Promise<State[K][string | number]['got']>): Promise<void> {
  const name = `${where}:${key}`, going = loading.get(name);
  if (going) return going;
  const { orgId, data: of } = getBase().S;
  const job = load().then((got) => {
    const { S } = getBase();
    if (S.orgId === orgId) set({ [where]: { ...S[where], [key]: { got, of, at: Date.now() } } });
  }).finally(() => loading.delete(name));
  loading.set(name, job);
  return job;
}

export interface Loaded { /** Everything that was asked for is there. */ ready: boolean; /** It could not be fetched. */ failed: boolean }
/** Runs `load` for every key that is not fresh, also when the signal comes back. */
function useOlder(keys: (string | number)[], ready: boolean, stale: (string | number)[], load: (key: any) => Promise<void>): Loaded {
  const { S } = useApp();
  const [failed, setFailed] = useState(false);
  const missing = stale.join();
  useEffect(() => {
    let here = true;
    Promise.all(stale.map(load)).then(() => here && setFailed(false), () => here && setFailed(true));
    return () => { here = false; };
  }, [missing, keys.join(), S.online]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ready, failed: failed && !ready };
}

/** The totals of these years, in S.books. */
export function useBooks(years: number[]): Loaded {
  const { S } = useApp();
  return useOlder(years, years.every((y) => S.books[y]), years.filter((y) => !isFresh(S, S.books[y], y)), (y: number) => fetchOnce('books', y, () => loadBooks(S.orgId!, y)));
}
/** The records of the company with the totals of older days put in, for a period from one day to another. */
export function useDays(from: string, to: string): Loaded & { data: OrgData } {
  const { S, V } = useApp();
  // Every day looks 30 days back for its prices, so records are not enough for the first days that are kept.
  const known = addDays(V.day, 31 - KEEP_DAYS);
  const loaded = useBooks(from < known ? yearsFor(from, to) : []);
  const data = useMemo((): OrgData => ({ ...S.data!, older: Object.values(S.books).flatMap((b) => b.got.days) }), [S.data, S.books]);
  return { ...loaded, data };
}

export const yearKey = (mill: Id, kind: HistoryKind, year: number) => `${mill}|${kind}|${year}`;
/** The records of one year at the open mill, in S.years. `year` 0: none are needed. */
export function useYear(kind: HistoryKind, year: number): Loaded {
  const { S, V } = useApp();
  const key = yearKey(V.mill.id, kind, year), have = S.years[key];
  return useOlder(year ? [key] : [], !year || !!have, year && !isFresh(S, have, year) ? [key] : [], () => fetchOnce('years', key, () => loadHistory(V.mill.id, kind, year)));
}
