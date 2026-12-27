// Each kind of record on one line, the same in every list: a name, an amount, and what stands below it.
// What it shows when it is opened is in details.ts. A new kind of record is one more function here and there.
import * as M from './model';
import type { App, OpenTable } from './store';
import type { Advance, CashCount, Expense, GateVisit, Id, MillingRun, OrgData, Purchase, Sale, StockAdjustment } from './types';

export type Tone = '' | 'pos' | 'neg' | 'wrn';
/** Green for a profit, red for a loss, black for nothing. */
export const toneOf = (profit: number | null | undefined): Tone => (!profit ? '' : profit < 0 ? 'neg' : 'pos');
/** A piece of the second line, with a colour when it says something is good, wrong or needs a look. */
export type Part = string | false | null | undefined | { text: string; tone: Tone };
export interface Line { title: string; amount?: string; tone?: Tone; parts: Part[] }
export type AnyRecord = { id: Id; mill_id?: Id | null; created_at: string; _pending?: boolean; _old?: boolean };
export type LineTable = OpenTable | 'gate_visits';

const LISTS: Record<OpenTable, (keyof OrgData)[]> = {
  paddy_purchases: ['buys', 'owedBuys'], milling_runs: ['runs'], sales: ['sales', 'owedSales'], expenses: ['expenses'], advances: ['advances'],
  orders: ['orders'], cash_counts: ['cash'], stock_adjustments: ['adj'],
};
export function findRecord(data: OrgData, table: OpenTable, id: Id): AnyRecord | undefined {
  for (const list of LISTS[table]) {
    const found = (data[list] as AnyRecord[] | undefined)?.find((r) => r.id === id);
    if (found) return found;
  }
}

/** Paid, paid in part or not paid yet. '' for people who do not see payments. */
export function payState({ V, data, t, f }: App, r: Purchase | Sale): Part {
  if (r.paid) return { text: M.paymentsOf(data, r).every((p) => p.how === 'transfer') ? t('paidTransfer') : t('paidL'), tone: 'pos' };
  if ('farmer_id' in r) {
    if (r.pay_no_why) return { text: t('payNo'), tone: 'neg' };
    if (!V.owner && M.needsPayOk(r, V.limit)) return { text: t('okWaitOwner'), tone: 'wrn' };
  } else if (!V.money) return '';
  const got = M.partsOf(data).get(r.id)?.total ?? 0;
  return { text: got ? t('leftOf')(f.rp(M.dueOf(r) - got)) : t('unpaidL'), tone: 'wrn' };
}
const buyerName = ({ data }: App, id: Id) => data.buyers?.find((b) => b.id === id)?.name || '–';
const itemName = ({ t }: App, item: Sale['item']) => t('items')[item || 'rice'].toLowerCase();
const byTransfer = ({ t }: App, how?: string) => how === 'transfer' && t('byTransfer');

/** The same names and amounts everywhere. `parts` starts after the time and the mill, which are the same for all. */
const LINES: { [K in LineTable]: (app: App, r: any) => Line } = {
  gate_visits: (app, r: GateVisit) => ({ title: r.plate, parts: [app.t('evTruck'), r.farmer_id && app.V.farmerName(r.farmer_id)] }),
  paddy_purchases: (app, r: Purchase) => ({
    title: app.V.farmerName(r.farmer_id), amount: app.f.rp(M.dueOf(r) + Number(r.advance_rp || 0)),
    parts: [`${app.f.fmt(r.net_kg)} kg ${itemName(app, 'paddy')}`, payState(app, r)],
  }),
  milling_runs: (app, r: MillingRun) => ({
    title: `${app.f.fmt(r.rice_kg)} kg ${itemName(app, 'rice')}`, amount: app.f.pct((Number(r.rice_kg) / Number(r.paddy_kg)) * 100),
    parts: [app.t('fromPaddy')(app.f.fmt(r.paddy_kg)), r.farmer_id && app.V.farmerName(r.farmer_id)],
  }),
  sales: (app, r: Sale) => ({
    title: buyerName(app, r.buyer_id), amount: app.V.money ? app.f.rp(M.dueOf(r)) : undefined, parts: [`${app.f.fmt(r.kg)} kg ${itemName(app, r.item)}`, payState(app, r)],
  }),
  expenses: (app, r: Expense) => ({
    title: app.t('expKinds')[r.kind] || r.kind, amount: app.f.rp(Number(r.amount_rp)),
    parts: [r.note, byTransfer(app, r.how), M.waiting(r) && { text: app.t('okWaitOwner'), tone: 'wrn' }],
  }),
  advances: (app, r: Advance) => ({
    title: app.V.farmerName(r.farmer_id), amount: (r.kind === 'repay' ? '−' : '') + app.f.rp(Number(r.amount_rp)), tone: r.kind === 'repay' ? 'pos' : '',
    parts: [r.kind === 'repay' ? app.t('advRepaid') : app.t('advGiven'), byTransfer(app, r.how), r.note, M.waiting(r) && { text: app.t('okWaitOwner'), tone: 'wrn' }],
  }),
  // Someone who may not see the buyers reads what has to go.
  orders: (app, r: M.OrderRow) => {
    const buyer = app.data.buyers?.find((b) => b.id === r.buyer_id)?.name;
    return { title: buyer ?? app.t('items')[r.item], amount: `${app.f.fmt(r.done ? r.kg : r.leftKg)} kg`, parts: buyer ? [itemName(app, r.item), orderState(app, r)] : [orderState(app, r)] };
  },
  cash_counts: (app, r: CashCount & { diff?: number | null }) => {
    const [text, tone] = cashState(app, r);
    return { title: app.f.rp(Number(r.counted_rp)), amount: text, tone, parts: [app.V.who(r.created_by), r.note] };
  },
  stock_adjustments: (app, r: StockAdjustment) => ({
    title: app.t('items')[r.item], amount: `${Number(r.kg) > 0 ? '+' : '−'}${app.f.fmt(Math.abs(Number(r.kg)))} kg`, tone: Number(r.kg) < 0 ? 'neg' : '', parts: [r.note, app.V.who(r.created_by)],
  }),
};
export const lineOf = (app: App, table: LineTable, r: AnyRecord): Line => LINES[table](app, r);

/** "late", "in 3 days" or "done", for an order. */
export function orderState({ t, f }: App, o: M.OrderRow): Part {
  if (o.done) return { text: t('ordIsDone'), tone: 'pos' };
  if (!o.due_on) return t('noDue');
  return { text: t('dueL')(f.dateShort(String(o.due_on).slice(0, 10)), o.daysLeft!), tone: o.daysLeft! < 0 ? 'neg' : o.daysLeft! <= 2 ? 'wrn' : '' };
}

/** A difference up to this many rupiah counts as right: small change. */
export const SMALL_CHANGE = 10000;
/** "Rp50.000 short", "exact" or "first count". */
export function cashState({ t, f }: App, c: CashCount): [string, Tone] {
  if (c.expected_rp == null) return [t('cashFirst'), ''];
  const diff = Number(c.counted_rp) - Number(c.expected_rp);
  if (Math.abs(diff) <= SMALL_CHANGE) return [diff ? t('cashNear')(f.rp(Math.abs(diff))) : t('cashExact'), 'pos'];
  return diff < 0 ? [t('cashShortL')(f.rp(-diff)), 'neg'] : [t('cashOverL')(f.rp(diff)), 'wrn'];
}

/** A record in a few words, for a question like "Delete ...?" */
export function shortName(app: App, table: LineTable, r: AnyRecord): string {
  const { title, amount } = lineOf(app, table, r);
  return amount && table !== 'cash_counts' ? `${title}, ${amount}` : title;
}
/** When and how something was paid: "24 Des 14.05, transfer". */
export const paidLine = ({ t, f }: App, p: M.Paid) => `${f.when(p.at)}, ${t('hows')[p.how].toLowerCase()}`;
