// Tax: the 0.5% rule, what to pay this month, and when the yearly return is due.
import type { Entity, MonthTurnover, Regime, Sale, TaxSettings } from '../types';
import { n, type Rows } from './basics.ts';
import { dayKey, daysBetween } from './time.ts';

export interface TaxItem { key: 'final' | 'pph25' | 'pph21' | 'pph23' | 'ppn'; rp: number }
export type TaxWhy = 'regDate' | 'newBadan' | 'yearsUsed' | 'ptOne';
export interface TaxPlan {
  entity: Entity; regime: Regime; final: boolean; tax: number; base: number; monthRp: number; otherRp: number; beforeRp: number;
  yearRp: number; lastYearRp: number; free: number; freeLeft: number; over: boolean; overLast: boolean; until: number | null; why: TaxWhy | null;
}
export interface YearlyReturn { year: number; due: string; daysLeft: number }
export interface TaxMonth {
  month: number; year: number; items: TaxItem[]; total: number; payBy: string; reportBy: string; daysLeft: number; plan: TaxPlan; yearly: YearlyReturn;
}

/** The rule for the 0.5% final income tax (PP 55/2022, changed by PP 20/2026 from 22 April 2026). */
export const TAX = {
  rate: 0.005,
  freeRp: 500000000, // a person's first Rp500 juta of sales in a year are free of it
  capRp: 4800000000, // above Rp4,8 miliar a year the business must use the normal rules from next year
  newBadanFrom: '2026-04-22', // CV, firma and PT registered from this day cannot use it
  years: { cv: 4, firma: 4, koperasi: 4, pt: 3 } as Partial<Record<Entity, number>>, // tax years a company may use it (PP 55/2022)
};

/**
 * Tax for the month being paid now. Up to the 15th that is last month's, after it this month's.
 * Under the 0.5% rule it is worked out from the recorded sales (turnover: [{ month: 'YYYY-MM', total_rp }]);
 * PPh 21, 23 and 25 are the amounts typed in Settings. Paid by the 15th; PPh 21 and 23 reported by the 20th.
 * Rice, broken rice and paddy are basic staples, so there is no VAT on them (PP 49/2022).
 */
export function taxMonth(settings: TaxSettings | null | undefined, now = Date.now(), turnover: Rows<MonthTurnover> = null, pending: Rows<Sale> = []): TaxMonth {
  const today = dayKey(now);
  const [y, m, d] = today.split('-').map(Number);
  const pad = (x: number) => String(x).padStart(2, '0');
  const late = d > 15;
  const py = late ? y : m === 1 ? y - 1 : y, pm = late ? m : m === 1 ? 12 : m - 1; // the month being taxed
  const dy = pm === 12 ? py + 1 : py, dm = pm === 12 ? 1 : pm + 1; // the month it is paid in
  const payBy = `${dy}-${pad(dm)}-15`, reportBy = `${dy}-${pad(dm)}-20`;
  const s = settings || {};
  const plan = taxPlan(s, py, pm, turnover, pending);
  const items: TaxItem[] = [
    ...(plan.final ? [{ key: 'final' as const, rp: plan.tax }] : [{ key: 'pph25' as const, rp: n(s.pph25_monthly) }]),
    { key: 'pph21', rp: n(s.pph21_monthly) },
    { key: 'pph23', rp: n(s.pph23_monthly) },
    { key: 'ppn', rp: 0 },
  ];
  return { month: pm, year: py, items, total: items.reduce((a, x) => a + x.rp, 0), payBy, reportBy, daysLeft: daysBetween(today, payBy), plan, yearly: yearlyReturn(s.entity || 'person', now) };
}

/** Sales per month from the server (one line for each mill) plus sales still waiting on this phone. */
function monthSales(turnover: Rows<MonthTurnover>, pending: Rows<Sale>): Map<string, { total: number; other: number }> {
  const out = new Map<string, { total: number; other: number }>();
  for (const r of turnover || []) {
    const x = out.get(r.month);
    out.set(r.month, { total: n(r.total_rp) + (x?.total ?? 0), other: n(r.other_rp) + (x?.other ?? 0) });
  }
  for (const r of pending || []) {
    if (r.deleted_at) continue;
    const k = dayKey(r.created_at || Date.now()).slice(0, 7), x = out.get(k) || { total: 0, other: 0 };
    const rp = n(r.total_rp) || Math.round(n(r.kg) * n(r.price_per_kg));
    x.total += rp;
    if (r.item === 'bran' || r.item === 'husk') x.other += rp;
    out.set(k, x);
  }
  return out;
}

/**
 * How the 0.5% rule applies to this business in year y, month m.
 * { final, tax, base, monthRp, yearRp, beforeRp, free, freeLeft, over, until, why }
 *  final: the 0.5% rule is used for this month. why: a reason it is not (or a thing to check).
 */
export function taxPlan(s: TaxSettings, y: number, m: number, turnover: Rows<MonthTurnover>, pending: Rows<Sale> = []): TaxPlan {
  const entity = s.entity || 'person', regime = s.regime || 'normal';
  const months = monthSales(turnover, pending);
  const key = (k: number) => `${y}-${String(k).padStart(2, '0')}`;
  const prior = Number(s.prior_year) === y ? n(s.prior_turnover_rp) : 0; // sales of this year before the app
  let beforeRp = prior;
  for (let k = 1; k < m; k++) beforeRp += months.get(key(k))?.total || 0;
  const monthRp = months.get(key(m))?.total || 0, otherRp = months.get(key(m))?.other || 0;
  let yearRp = beforeRp + monthRp;
  for (let k = m + 1; k <= 12; k++) yearRp += months.get(key(k))?.total || 0;
  const free = entity === 'person' ? TAX.freeRp : 0;
  // Only the part of this month's sales above the free Rp500 juta (counted from January) is taxed.
  const base = Math.max(0, beforeRp + monthRp - free) - Math.max(0, beforeRp - free);
  const lastYearRp = [...months].filter(([k]) => k.startsWith(`${y - 1}-`)).reduce((a, [, v]) => a + v.total, 0);
  // Which years a company may use it.
  let until: number | null = null, why: TaxWhy | null = null;
  const reg = s.registered_on || null, regYear = reg ? Number(reg.slice(0, 4)) : null;
  if (TAX.years[entity]) {
    if (!reg) why = 'regDate';
    else if (entity !== 'koperasi' && reg >= TAX.newBadanFrom) why = 'newBadan';
    else { until = regYear! + TAX.years[entity]! - 1; if (y > until) why = 'yearsUsed'; }
  } else if (entity === 'pt_one') why = 'ptOne';
  const blocked = why === 'newBadan' || why === 'yearsUsed';
  const final = regime === 'final05' && !blocked;
  return {
    entity, regime, final, tax: final ? Math.floor(base * TAX.rate) : 0, base, monthRp, otherRp, beforeRp, yearRp, lastYearRp,
    free, freeLeft: Math.max(0, free - beforeRp - monthRp), over: yearRp > TAX.capRp, overLast: lastYearRp > TAX.capRp,
    until, why: regime === 'final05' ? why : null,
  };
}

/** When the yearly tax return is due: persons by 31 March, companies by 30 April. */
export function yearlyReturn(entity: Entity, now = Date.now()): YearlyReturn {
  const today = dayKey(now), y = Number(today.slice(0, 4)), md = entity === 'person' ? '03-31' : '04-30';
  // after this year's date has passed, the next one is for this year, due next year
  const due = today <= `${y}-${md}` ? `${y}-${md}` : `${y + 1}-${md}`;
  return { year: Number(due.slice(0, 4)) - 1, due, daysLeft: daysBetween(today, due) };
}
