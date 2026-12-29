// The core sums on one kilo of rice: profit, break-even, cost, and buy or wait.
import { n } from './basics.ts';

export interface Prices { paddy?: number | null; yield?: number | null; sell?: number | null; proc?: number | null; byp?: number | null }
export type Verdict = 'buy' | 'wait' | 'even';

/**
 * Profit or loss on one kg of rice.
 * profit per kg = selling price + by-products - paddy price / yield - milling cost
 * c = { paddy, yield (percent), sell, proc, byp }
 */
export function margin(c: Prices | null | undefined): number | null {
  if (!c || !(n(c.yield) > 0) || c.paddy == null || c.sell == null) return null;
  return n(c.sell) + n(c.byp) - n(c.paddy) / (n(c.yield) / 100) - n(c.proc);
}
/** Highest paddy price that still breaks even: (sell + by-products - milling cost) x yield. */
export function breakEven(c: Prices | null | undefined): number | null {
  if (!c || !(n(c.yield) > 0) || c.sell == null) return null;
  return ((n(c.sell) + n(c.byp) - n(c.proc)) * n(c.yield)) / 100;
}
/** Cost of one kg of rice: paddy / yield + milling cost. */
export function costPerKg(c: Prices | null | undefined): number | null {
  if (!c || !(n(c.yield) > 0) || c.paddy == null) return null;
  return n(c.paddy) / (n(c.yield) / 100) + n(c.proc);
}
/** 'buy', 'wait' or 'even', with Rp60 per kg either side counted as break-even. */
export function verdict(g: number | null | undefined): Verdict | null {
  if (g == null) return null;
  return g > 60 ? 'buy' : g < -60 ? 'wait' : 'even';
}
/** Weighted average price; null when there is nothing to average. */
export function avgPrice(rows: Record<string, any>[], kgKey = 'kg', priceKey = 'price_per_kg'): number | null {
  let kg = 0, rp = 0;
  for (const r of rows) { kg += n(r[kgKey]); rp += n(r[kgKey]) * n(r[priceKey]); }
  return kg > 0 ? rp / kg : null;
}
