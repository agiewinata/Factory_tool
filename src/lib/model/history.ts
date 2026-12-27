// The history page: records of a period, newest first, and their totals.
import type { Id, Item, MillingRun, OrgData, Purchase, Sale } from '../types';
import { live, n } from './basics.ts';
import { dk, inWindow } from './daily.ts';
import { addDays, dayKey } from './time.ts';

export type PeriodKey = 'week' | 'month' | 'lastMonth' | '30' | '90';
export type HistoryKind = 'buys' | 'runs' | 'sales';
type HistoryRecord = Partial<Omit<Purchase, 'farmer_id'>> & Partial<MillingRun> & Partial<Sale> & { id: Id; mill_id: Id; created_at: string };
export type HistoryRow = HistoryRecord & { day: string; mill: string; who: string; total: number | null; yield: number | null };
export interface HistoryTotals { count: number; kg: number; rp: number | null; yield: number | null }

/** First and last day of a period: 'week' (7 days), 'month' (this month), 'lastMonth', '30' or '90' days. */
export function periodDays(period: PeriodKey, now = Date.now()): { from: string; to: string } {
  const today = dayKey(now);
  const [y, m] = today.split('-').map(Number);
  const pad = (x: number) => String(x).padStart(2, '0');
  if (period === 'month') return { from: `${y}-${pad(m)}-01`, to: today };
  if (period === 'lastMonth') {
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    return { from: `${py}-${pad(pm)}-01`, to: addDays(`${y}-${pad(m)}-01`, -1) };
  }
  const k = period === 'week' ? 7 : period === '90' ? 90 : 30;
  return { from: addDays(today, -(k - 1)), to: today };
}

/** The first and last day of a month like '2026-06'. */
export const monthDays = (month: string) => { const from = `${month}-01`; return { from, to: addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1) }; };
/** This month and the ones before it, newest first: '2026-12', '2026-11' and on. */
export const monthsBack = (day: string, count: number) => {
  const [y, m] = day.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7));
};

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

/** The rows with these words in the name, the weight, the price or what was sold: "darto", "4820", "dedak". */
export function searchRows(rows: HistoryRow[], words: string, items: Partial<Record<Item, string>> = {}): HistoryRow[] {
  const find = words.trim().toLowerCase(), digits = find.replace(/[.,\s]/g, '');
  if (!find) return rows;
  const numbers = (r: HistoryRow) => [r.gross_kg, r.net_kg, r.kg, r.rice_kg, r.paddy_kg, r.price_per_kg, r.total].map((v) => String(Math.round(n(v))));
  const sold = (r: HistoryRow) => (r.item && items[r.item]?.toLowerCase()) ?? '';
  return rows.filter((r) => r.who.toLowerCase().includes(find) || sold(r).includes(find) || (/^\d+$/.test(digits) && numbers(r).includes(digits)));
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
