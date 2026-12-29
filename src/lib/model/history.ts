// The history page: records of a period, newest first, and their totals.
import type { Id, MillingRun, OrgData, Purchase, Sale } from '../types';
import { live, n } from './basics.ts';
import { dk, inWindow } from './daily.ts';
import { spanDays } from './periods.ts';
import { addDays, dayKey, monthStart } from './time.ts';

export type PeriodKey = 'week' | 'month' | 'lastMonth' | '30' | '90' | 'year';
export type HistoryKind = 'buys' | 'runs' | 'sales';
type HistoryRecord = Partial<Omit<Purchase, 'farmer_id'>> & Partial<MillingRun> & Partial<Sale> & { id: Id; mill_id: Id; created_at: string };
export type HistoryRow = HistoryRecord & { day: string; mill: string; who: string; total: number | null; yield: number | null };
export interface HistoryTotals { count: number; kg: number; rp: number | null; yield: number | null }

const LAST_DAYS = { week: 7, 30: 30, 90: 90 } as const;
/** First and last day of a period: the last 7, 30 or 90 days, this month, last month, or a whole `year`. */
export function periodDays(period: PeriodKey, now = Date.now(), year = 0): { from: string; to: string } {
  const today = dayKey(now);
  if (period === 'year') return { from: monthStart(year, 0), to: `${year}-12-31` };
  if (period === 'lastMonth') return spanDays('month', today, 1);
  if (period === 'month') return { from: spanDays('month', today).from, to: today };
  return { from: addDays(today, 1 - LAST_DAYS[period]), to: today };
}

/** Records of one kind in a period, newest first, with names filled in. kind: 'buys', 'runs' or 'sales'. */
export function historyRows(data: OrgData, kind: HistoryKind, millIds: Id[], from: string, to: string): HistoryRow[] {
  const farmers = new Map(live(data.farmers).map((f) => [f.id, f.name]));
  const buyers = new Map(live(data.buyers).map((b) => [b.id, b.name]));
  const mills = new Map((data.mills || []).map((m) => [m.id, m.name]));
  return inWindow(live(data[kind] as HistoryRecord[]).filter((r) => millIds.includes(r.mill_id)), from, to)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map((r) => ({
      ...r,
      day: dk(r),
      mill: mills.get(r.mill_id) || '',
      who: kind === 'sales' ? buyers.get(r.buyer_id!) || '' : farmers.get(r.farmer_id!) || '',
      total: kind === 'runs' ? null : n(r.total_rp ?? Math.round(n(r.net_kg ?? r.kg) * n(r.price_per_kg))),
      yield: kind === 'runs' ? (n(r.rice_kg) / n(r.paddy_kg)) * 100 : null,
    }));
}

/** Totals of a list of history rows. */
export function historyTotals(rows: HistoryRow[], kind: HistoryKind): HistoryTotals {
  const kg = rows.reduce((a, r) => a + n(kind === 'buys' ? r.net_kg : kind === 'runs' ? r.rice_kg : r.kg), 0);
  const paddy = kind === 'runs' ? rows.reduce((a, r) => a + n(r.paddy_kg), 0) : 0;
  return {
    count: rows.length,
    kg,
    rp: kind === 'runs' ? null : rows.reduce((a, r) => a + n(r.total), 0),
    yield: kind === 'runs' && paddy > 0 ? (kg / paddy) * 100 : null,
  };
}
