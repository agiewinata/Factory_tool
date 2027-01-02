// Simple bookkeeping: profit and loss, and money in and out, per month of a year.
// Profit here counts the rice that was SOLD. The profit calendar counts the rice that was MILLED that day, so in a month in
// which the stock of rice grows or shrinks the two differ. The page says so.
import type { Books, CashPart, DayRow, ExpenseKind, Id } from '../types';
import { n } from './basics.ts';

export interface BookMonth {
  /** 1 to 12; 0 is the whole year. */
  month: number;
  rice: number; other: number; /** The fee for milling somebody else's paddy, and the rice that was kept for it, at what rice costs here. */ toll: number; income: number;
  /** What the paddy cost for the rice that was sold; null while no price or yield is known. */
  paddy: number | null; costs: Partial<Record<ExpenseKind, number>>; spent: number; profit: number | null; soldKg: number;
  money: Record<MoneyKey, number>; moneyIn: number; moneyOut: number;
}
export type MoneyKey = Exclude<CashPart, 'opening'>;
export const MONEY_IN: MoneyKey[] = ['sales', 'toll', 'repaid', 'oldIn'], MONEY_OUT: MoneyKey[] = ['paddy', 'expenses', 'advances', 'oldOut'];

const add = (a: number | null, b: number | null) => (a == null || b == null ? null : a + b);
type Sums = Record<'buyKg' | 'buyRp' | 'paddyKg' | 'riceKg' | 'saleKg' | 'saleRp' | 'otherRp' | 'tollRp' | 'tollKeptKg', number>;
function sumOf(days: DayRow[]): Sums {
  const s: Sums = { buyKg: 0, buyRp: 0, paddyKg: 0, riceKg: 0, saleKg: 0, saleRp: 0, otherRp: 0, tollRp: 0, tollKeptKg: 0 };
  for (const d of days) for (const k in s) s[k as keyof Sums] += n(d[k as keyof Sums]);
  return s;
}

/** The paddy for one kilo of rice, per month: the price paid that month over the yield of that month. A month without either takes the nearest one before it, or else after it. */
function paddyPerKg(months: Sums[]): (number | null)[] {
  const nearest = (values: (number | null)[]) => values.map((v, i) => v ?? values.slice(0, i).findLast((x) => x != null) ?? values.slice(i).find((x) => x != null) ?? null);
  const price = nearest(months.map((m) => (m.buyKg > 0 ? m.buyRp / m.buyKg : null))), rice = nearest(months.map((m) => (m.paddyKg > 0 ? m.riceKg / m.paddyKg : null)));
  return months.map((_, i) => (price[i] && rice[i] ? price[i]! / rice[i]! : null));
}

export const emptyBook = (month: number): BookMonth => ({
  month, rice: 0, other: 0, toll: 0, income: 0, paddy: 0, costs: {}, spent: 0, profit: 0, soldKg: 0, money: { sales: 0, toll: 0, repaid: 0, oldIn: 0, paddy: 0, expenses: 0, advances: 0, oldOut: 0 }, moneyIn: 0, moneyOut: 0,
});
export function plusBook(a: BookMonth, b: BookMonth): BookMonth {
  const both = <K extends string>(x: Partial<Record<K, number>>, y: Partial<Record<K, number>>) =>
    Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, n(x[k as K]) + n(y[k as K])]));
  return {
    month: a.month, rice: a.rice + b.rice, other: a.other + b.other, toll: a.toll + b.toll, income: a.income + b.income, paddy: add(a.paddy, b.paddy), spent: a.spent + b.spent, profit: add(a.profit, b.profit), soldKg: a.soldKg + b.soldKg,
    costs: both(a.costs, b.costs), money: both(a.money, b.money) as BookMonth['money'], moneyIn: a.moneyIn + b.moneyIn, moneyOut: a.moneyOut + b.moneyOut,
  };
}

/** The books of one mill: January to December. */
function ofOneMill(books: Books, mill: Id): BookMonth[] {
  const days = books.days.filter((d) => d.mill_id === mill);
  const sums = Array.from({ length: 12 }, (_, i) => sumOf(days.filter((d) => Number(d.day.slice(5, 7)) === i + 1))), perKg = paddyPerKg(sums);
  return sums.map((s, i) => {
    const month = i + 1, costs = Object.fromEntries(books.costs.filter((c) => c.mill_id === mill && c.month === month).map((c) => [c.kind, n(c.rp)]));
    const paid = books.money.find((m) => m.mill_id === mill && m.month === month), money = { ...emptyBook(0).money, ...paid } as BookMonth['money'];
    // Rice that was kept as a fee came in without buying paddy. It is income now, at what other rice costs here, and that is taken off when it is sold.
    const toll = s.tollRp + s.tollKeptKg * (perKg[i] ?? 0), income = s.saleRp + s.otherRp + toll, spent = Object.values(costs).reduce((a, x) => a + x, 0);
    const paddy = !s.saleKg ? 0 : perKg[i] == null ? null : s.saleKg * perKg[i]!;
    const total = (keys: MoneyKey[]) => keys.reduce((a, k) => a + n(money[k]), 0);
    return { month, rice: s.saleRp, other: s.otherRp, toll, income, paddy, costs, spent, profit: add(income - spent, paddy == null ? null : -paddy), soldKg: s.saleKg, money, moneyIn: total(MONEY_IN), moneyOut: total(MONEY_OUT) };
  });
}
/** The books of these mills together: the 12 months, and the whole year. */
export function bookYear(books: Books, mills: Id[]): { months: BookMonth[]; year: BookMonth } {
  const months = mills.map((m) => ofOneMill(books, m)).reduce((a, b) => a.map((x, i) => plusBook(x, b[i])), Array.from({ length: 12 }, (_, i) => emptyBook(i + 1)));
  return { months, year: months.reduce(plusBook, emptyBook(0)) };
}
