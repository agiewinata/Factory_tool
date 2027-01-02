// The daily report: today's totals per mill and for all of them together.
import type { Id, Mill, OrgData } from '../types';
import { n } from './basics.ts';
import { dayOf, inMill, onDay } from './daily.ts';
import { dayProfit, millStock, type StockByItem } from './mill.ts';
import { advanceLeft, owed } from './money.ts';
import { orderRows } from './orders.ts';
import { dayKey } from './time.ts';

export interface DayReportMill {
  id: Id; name: string; paddyKg: number; paddyRp: number; riceKg: number; milledKg: number; yield: number | null;
  saleKg: number; saleRp: number; /** Milled for others, and the fee for it. */ tollKg: number; tollRp: number; costRp: number; profit: number | null; stock: StockByItem;
}
export interface DayReport {
  day: string; per: DayReportMill[];
  total: { paddyKg: number; paddyRp: number; riceKg: number; saleRp: number; tollKg: number; tollRp: number; costRp: number; profit: number | null };
  owedFarmers: number; owedBuyers: number; advancesLeft: number; ordersOpen: number;
}

/** Today's totals for the daily report, per mill and for all of them together. */
export function dayReport(data: OrgData, mills: Mill[], now = Date.now()): DayReport {
  const day = dayKey(now);
  const ids = mills.map((m) => m.id);
  const per = mills.map((m) => {
    const x = dayOf(data, m.id, day);
    const sales = onDay(inMill(data.sales, m.id), day);
    const other = sales.filter((r) => (r.item || 'rice') !== 'rice').reduce((a, r) => a + n(r.kg) * n(r.price_per_kg), 0);
    return {
      id: m.id, name: m.name,
      paddyKg: x.buyKg, paddyRp: x.buyRp, riceKg: x.riceKg, milledKg: x.paddyKg,
      yield: x.paddyKg > 0 ? (x.riceKg / x.paddyKg) * 100 : null,
      saleKg: x.saleKg, saleRp: x.saleRp + other, tollKg: x.tollRiceKg, tollRp: x.tollRp, costRp: x.costRp,
      profit: dayProfit(data, m, day),
      stock: millStock(data, m.id),
    };
  });
  const sum = (k: 'paddyKg' | 'paddyRp' | 'riceKg' | 'saleRp' | 'tollKg' | 'tollRp' | 'costRp' | 'profit'): number => per.reduce((a, r) => a + (r[k] == null ? 0 : r[k]), 0);
  const o = owed(data, ids, now);
  return {
    day, per,
    total: { paddyKg: sum('paddyKg'), paddyRp: sum('paddyRp'), riceKg: sum('riceKg'), saleRp: sum('saleRp'), tollKg: sum('tollKg'), tollRp: sum('tollRp'), costRp: sum('costRp'), profit: per.some((r) => r.profit == null) ? null : sum('profit') },
    owedFarmers: o.farmers.total, owedBuyers: o.buyers.total,
    advancesLeft: [...advanceLeft(data).values()].reduce((a, v) => a + v.left, 0),
    ordersOpen: orderRows(data, ids, now).filter((r) => !r.done).length,
  };
}
