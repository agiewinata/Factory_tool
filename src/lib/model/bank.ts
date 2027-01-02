// A short report about the business for a bank: the last twelve whole months, and where everything stands today.
import type { Books, Id, Mill, OrgData } from '../types';
import { n } from './basics.ts';
import { bookYear, emptyBook, plusBook, type BookMonth } from './books.ts';
import { millStock, millTerms } from './mill.ts';
import { advanceLeft, cashRows, owed } from './money.ts';
import { permitRows, type PermitRow } from './permits.ts';
import { dayKey } from './time.ts';

export interface BankMonth extends BookMonth { year: number; madeKg: number }
export interface BankYear { months: BankMonth[]; sum: BookMonth; madeKg: number; /** What a month earned on average, over the months whose profit is known. */ average: number | null; good: number }

/** The years of totals that the report needs: this one and the one before. */
export const bankYears = (now = Date.now()): number[] => { const y = Number(dayKey(now).slice(0, 4)); return [y - 1, y]; };
/** The twelve whole months before this one, from the first month that has any records. */
export function bankYear(books: Books[], mills: Id[], now = Date.now()): BankYear {
  const [year, month] = dayKey(now).split('-').map(Number), until = year * 12 + month - 1;
  const all = books.flatMap((b): BankMonth[] => bookYear(b, mills).months.map((m) => ({
    ...m, year: b.year, madeKg: b.days.filter((d) => mills.includes(d.mill_id) && Number(d.day.slice(5, 7)) === m.month).reduce((a, d) => a + n(d.riceKg) + n(d.tollRiceKg), 0),
  }))).filter((m) => { const k = m.year * 12 + m.month - 1; return k < until && k >= until - 12; }).sort((a, b) => a.year - b.year || a.month - b.month);
  const first = all.findIndex((m) => m.income || m.spent || m.madeKg || m.moneyIn || m.moneyOut), months = first < 0 ? [] : all.slice(first);
  const known = months.filter((m) => m.profit != null);
  return {
    months, sum: months.reduce(plusBook, emptyBook(0)), madeKg: months.reduce((a, m) => a + m.madeKg, 0),
    average: known.length ? known.reduce((a, m) => a + m.profit!, 0) / known.length : null, good: known.filter((m) => m.profit! > 0).length,
  };
}

export interface BankPosition { stock: number; owed: number; advances: number; cash: number | null; debt: number; net: number; capacity: number; buyers: number; farmers: number; permits: PermitRow[] }
/** What the business has and owes today, as far as it is written down. The stock counts for what it cost. */
export function bankPosition(data: OrgData, mills: Mill[], now = Date.now()): BankPosition {
  const ids = mills.map((m) => m.id), day = dayKey(now), bills = owed(data, ids, now), here = (id: Id) => ids.includes(id);
  const stock = mills.reduce((sum, m) => {
    const kg = millStock(data, m.id), { paddy, yield: y } = millTerms(data, m, day);
    return sum + Math.max(0, kg.paddy) * n(paddy) + (y ? (Math.max(0, kg.rice) * n(paddy)) / (y / 100) : 0);
  }, 0);
  const left = advanceLeft(data), advances = data.farmers.filter((f) => here(f.mill_id)).reduce((a, f) => a + n(left.get(f.id)?.left), 0);
  const counts = ids.map((id) => cashRows(data, [id])[0]).filter(Boolean), cash = counts.length ? counts.reduce((a, c) => a + n(c.counted_rp), 0) : null;
  const people = (rows: { mill_id: Id; who?: Id }[]) => new Set(rows.filter((r) => here(r.mill_id)).map((r) => r.who)).size;
  return {
    stock, owed: bills.buyers.total, advances, cash, debt: bills.farmers.total, net: stock + bills.buyers.total + advances + n(cash) - bills.farmers.total,
    capacity: mills.reduce((a, m) => a + n(m.capacity_t_day), 0), buyers: people(data.sales.map((s) => ({ mill_id: s.mill_id, who: s.buyer_id }))), farmers: people(data.sold.filter((s) => s.loads).map((s) => ({ mill_id: farmerMill(data, s.farmer_id), who: s.farmer_id }))),
    permits: permitRows(data, ids, now).filter((p) => p.daysLeft == null || p.daysLeft >= 0),
  };
}
const farmerMill = (data: OrgData, id: Id): Id => data.farmers.find((f) => f.id === id)?.mill_id ?? '';
