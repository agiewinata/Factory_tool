// The demo only: the older numbers that the real server adds up in the database (server/books.ts and the totals of server/sync-parts.ts).
import type { Books, DayRow, Id, MonthTurnover, OrgData, Sold } from './types';
import { EXPENSE_KINDS } from './model/money.ts';
import { dayKey } from './model/time.ts';
import { tollResult } from './model/toll.ts';
import { n, type Row } from './preview-rules';

const there = <T extends { deleted_at?: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at);
/** Rows with the same key become one, with their numbers added up. */
function addUp<T extends object>(rows: { key: string; start: object; add: Record<string, number> }[]): T[] {
  const out = new Map<string, Row>();
  for (const { key, start, add } of rows) {
    let r = out.get(key);
    if (!r) out.set(key, (r = { ...start }));
    for (const [name, value] of Object.entries(add)) if (value) r[name] = n(r[name]) + value;
  }
  return [...out.values()] as T[];
}

/** Every result of milling for others, with what was agreed about it. */
const tollMade = (data: OrgData): Row[] => {
  const lots = new Map(data.tollLots.map((l) => [l.id, l.terms_id])), terms = new Map(data.tollTerms.map((t) => [t.id, t]));
  return there(data.tollRuns).map((r) => { const deal = terms.get(lots.get(r.lot_id)!); return { ...r, extras: deal?.extras, ...tollResult(r, deal) }; });
};

/** Sales and fees per mill and month, for the tax. */
export const turnoverOf = (data: OrgData): MonthTurnover[] => addUp<MonthTurnover>([...there(data.sales) as Row[], ...tollMade(data).map((r): Row => ({ ...r, item: 'husk', total_rp: r.feeRp }))].map(({ mill_id, created_at, item, total_rp }) => {
  const month = dayKey(created_at).slice(0, 7);
  return { key: mill_id + month, start: { mill_id, month, total_rp: 0, other_rp: 0 }, add: { total_rp: n(total_rp), other_rp: item === 'bran' || item === 'husk' ? n(total_rp) : 0 } };
})).sort((a, b) => (a.month < b.month ? -1 : 1));

/** What every farmer ever sold. */
export function soldBy(data: OrgData): Sold[] {
  const last = new Map<Id, string>(), buys = there(data.buys);
  for (const r of buys) if (r.created_at > (last.get(r.farmer_id) ?? '')) last.set(r.farmer_id, r.created_at);
  return addUp<Sold>(buys.map((r) => ({ key: r.farmer_id, start: { farmer_id: r.farmer_id, last_at: last.get(r.farmer_id) }, add: { loads: 1, kg: n(r.net_kg), rp: n(r.total_rp) } })));
}

type Add = (r: Row) => Record<string, number>;
/** GET /api/books */
export function booksOf(data: OrgData, year: number): Books {
  /** The records of this year, each with what it adds to its mill and day (or month). */
  const pieces = (rows: Row[], dayOf: (r: Row) => string | null, add: Add, per: 'day' | 'month' = 'day') => there(rows).flatMap((r) => {
    const day = dayOf(r);
    if (day?.slice(0, 4) !== String(year)) return [];
    const when = per === 'day' ? { day } : { month: Number(day.slice(5, 7)) };
    return [{ key: `${r.mill_id}|${Object.values(when)[0]}`, start: { mill_id: r.mill_id, ...when }, add: add(r) }];
  });
  const made = (r: Row) => dayKey(r.created_at), paid = (r: Row) => (r.paid && r.paid_at ? dayKey(r.paid_at) : null), rp = (r: Row) => n(r.kg ?? r.net_kg) * n(r.price_per_kg);
  const expenses = (data.expenses as Row[]).filter((r) => r.approved_at), advances = (data.advances as Row[]).filter((r) => r.approved_at && !r.import_id), spent = (r: Row) => r.spent_on;
  return {
    year,
    days: addUp<DayRow>([
      ...pieces(data.buys, made, (r) => ({ buyKg: n(r.net_kg), buyRp: rp(r) })), ...pieces(data.runs, made, (r) => ({ paddyKg: n(r.paddy_kg), riceKg: n(r.rice_kg) })),
      ...pieces(data.sales, made, (r): Record<string, number> => (r.item === 'rice' ? { saleKg: n(r.kg), saleRp: rp(r) } : { otherRp: rp(r) })), ...pieces(expenses, spent, (r) => ({ costRp: n(r.amount_rp) })),
      ...pieces(tollMade(data), made, (r) => ({ tollPaddyKg: n(r.paddy_kg), tollRiceKg: n(r.rice_kg), tollRp: n(r.feeRp), tollKeptKg: n(r.keptKg), tollExtraKg: r.extras === 'mill' ? n(r.rice_kg) : 0 })),
    ]),
    costs: EXPENSE_KINDS.flatMap((kind) => addUp<Books['costs'][number]>(pieces(expenses.filter((r) => r.kind === kind), spent, (r) => ({ rp: n(r.amount_rp) }), 'month')).map((r) => ({ ...r, kind }))),
    money: addUp<Books['money'][number]>([
      ...pieces(data.sales, paid, (r) => ({ sales: n(r.total_rp) }), 'month'), ...pieces(data.buys, paid, (r) => ({ paddy: n(r.total_rp) - n(r.advance_rp) }), 'month'),
      ...pieces(expenses, spent, (r) => ({ expenses: n(r.amount_rp) }), 'month'), ...pieces(advances, (r) => r.given_on, (r) => ({ [r.kind === 'repay' ? 'repaid' : 'advances']: n(r.amount_rp) }), 'month'),
      ...pieces(data.tollFees, (r) => dayKey(r.paid_at), (r) => ({ toll: n(r.amount_rp) }), 'month'), ...pieces(data.debts, paid, (r) => ({ [r.buyer_id ? 'oldIn' : 'oldOut']: n(r.amount_rp) }), 'month'),
    ]),
  };
}
