// Everything about one record, line by line, for when it is opened (components/record/OpenRecord.tsx) and what may be done with it.
import * as M from './model';
import { cashState, orderState, payState, type AnyRecord, type Tone } from './lines';
import type { App, OpenTable, SheetContent } from './store';
import type { Advance, CashCount, CashPart, Expense, Id, MillingRun, Purchase, Sale, StockAdjustment } from './types';

/** `sum`: a total, in bigger letters. */
export interface Detail { label: string; value: string; tone?: Tone; sum?: boolean }
type Maybe = Detail | false | null | undefined | 0 | '';

const state = (app: App, r: Purchase | Sale): Maybe => {
  const s = payState(app, r);
  return typeof s === 'object' && s && { label: app.t('statusL'), value: s.text, tone: s.tone };
};
const noted = ({ t }: App, r: { note?: string | null }): Maybe => r.note && { label: t('note'), value: r.note };
const how = ({ t }: App, r: { how?: string }): Maybe => ({ label: t('howL'), value: t('hows')[r.how === 'transfer' ? 'transfer' : 'cash'] });
const waits = ({ t }: App, r: { approved_at?: string | null }): Maybe => M.waiting(r) && { label: t('statusL'), value: t('okWaitOwner'), tone: 'wrn' };

const DETAILS: { [K in OpenTable]: (app: App, r: any) => Maybe[] } = {
  paddy_purchases: (app, r: Purchase) => {
    const { V, t, f } = app, kept = Number(r.advance_rp || 0);
    return [
      { label: t('farmer'), value: V.farmerName(r.farmer_id) },
      { label: t('grossL'), value: f.kilos(Number(r.gross_kg)) },
      Number(r.deduction_kg) > 0 && { label: t('deductionL'), value: '−' + f.kilos(Number(r.deduction_kg)) },
      Number(r.deduction_kg) > 0 && { label: t('netL'), value: f.kilos(Number(r.net_kg)) },
      { label: t('moistL'), value: f.pct(Number(r.moisture_pct)) },
      { label: t('priceL'), value: f.rp(Number(r.price_per_kg)) },
      { label: t('total'), value: f.rp(M.dueOf(r) + kept), sum: true },
      kept > 0 && { label: t('advTake'), value: '−' + f.rp(kept) },
      kept > 0 && { label: t('toPay'), value: f.rp(M.dueOf(r)), sum: true },
      state(app, r),
      !r.paid && r.pay_no_why && { label: t('payNoWhy'), value: r.pay_no_why, tone: 'neg' },
    ];
  },
  milling_runs: (app, r: MillingRun) => {
    const { V, t, f } = app, others = (['broken', 'bran', 'husk'] as const).filter((k) => Number(r[`${k}_kg`]) > 0);
    return [
      { label: t('farmer'), value: r.farmer_id ? V.farmerName(r.farmer_id) : t('mixed') },
      { label: t('paddyKg'), value: f.kilos(Number(r.paddy_kg)) },
      { label: t('riceKg'), value: f.kilos(Number(r.rice_kg)) },
      { label: t('yield'), value: f.pct((Number(r.rice_kg) / Number(r.paddy_kg)) * 100), sum: true },
      ...others.map((k) => ({ label: t('items')[k], value: f.kilos(Number(r[`${k}_kg`])) })),
      r.head_rice_pct != null && { label: t('qHead'), value: f.pct(Number(r.head_rice_pct)) },
    ];
  },
  sales: (app, r: Sale) => {
    const { V, data, t, f } = app;
    return [
      { label: t('buyer'), value: data.buyers.find((b) => b.id === r.buyer_id)?.name || '–' },
      { label: t('itemL'), value: t('items')[r.item || 'rice'] },
      { label: t('weightL'), value: f.kilos(Number(r.kg)) },
      { label: t('priceL'), value: f.rp(Number(r.price_per_kg)) },
      V.money && { label: t('total'), value: f.rp(M.dueOf(r)), sum: true },
      state(app, r),
    ];
  },
  expenses: (app, r: Expense) => [
    { label: app.t('expKind'), value: app.t('expKinds')[r.kind] || r.kind }, { label: app.t('dateL'), value: app.f.dateYear(String(r.spent_on).slice(0, 10)) },
    { label: app.t('amountL'), value: app.f.rp(Number(r.amount_rp)), sum: true }, how(app, r), waits(app, r), noted(app, r),
  ],
  advances: (app, r: Advance) => [
    { label: app.t('farmer'), value: app.V.farmerName(r.farmer_id) }, { label: app.t('dateL'), value: app.f.dateYear(String(r.given_on).slice(0, 10)) },
    { label: r.kind === 'repay' ? app.t('advRepaidL') : app.t('advGivenL'), value: app.f.rp(Number(r.amount_rp)), sum: true }, how(app, r), waits(app, r), noted(app, r),
  ],
  orders: (app, r: M.OrderRow) => {
    const { data, t, f } = app, due = orderState(app, r), buyer = data.buyers.find((b) => b.id === r.buyer_id);
    return [
      !!buyer && { label: t('buyer'), value: buyer.name },
      { label: t('itemL'), value: t('items')[r.item] },
      { label: t('orderedL'), value: f.kilos(Number(r.kg)) },
      { label: t('deliveredL'), value: f.kilos(r.deliveredKg) },
      { label: t('leftKgL'), value: f.kilos(r.leftKg), sum: true },
      r.price_per_kg && { label: t('priceL'), value: f.rp(Number(r.price_per_kg)) },
      typeof due === 'object' && due ? { label: t('dueShort'), value: due.text, tone: due.tone } : { label: t('dueShort'), value: String(due) },
      noted(app, r),
    ];
  },
  cash_counts: (app, r: CashCount) => {
    const { t, f } = app, [text, tone] = cashState(app, r);
    return [
      ...(r.parts ? cashPartRows(app, r.parts) : []),
      r.expected_rp != null && { label: t('cashShouldL'), value: f.rp(Number(r.expected_rp)), sum: true },
      { label: t('cashCountedL'), value: f.rp(Number(r.counted_rp)), sum: true },
      { label: t('cashDiffL'), value: text, tone },
      noted(app, r),
    ];
  },
  stock_adjustments: (app, r: StockAdjustment) => [
    { label: app.t('itemL'), value: app.t('items')[r.item] },
    { label: app.t('changedByL'), value: `${Number(r.kg) > 0 ? '+' : '−'}${app.f.kilos(Math.abs(Number(r.kg)))}`, sum: true }, noted(app, r),
  ],
};
/** What was added to and taken from the cash box since the count before. */
const SIGN: Record<CashPart, string> = { opening: '', sales: '+', repaid: '+', paddy: '−', expenses: '−', advances: '−' };
export const cashPartRows = ({ t, f }: App, parts: Partial<Record<CashPart, number>>) => (Object.keys(SIGN) as CashPart[]).map((key) => ({ key, label: t('cashParts')[key], value: SIGN[key] + f.rp(Number(parts[key] || 0)) }));

/** The lines of a record, ending with where, when and by whom it was written down. */
export function detailsOf(app: App, table: OpenTable, r: AnyRecord & { created_by?: string | null; replaces?: Id | null }): Detail[] {
  const { V, t, f } = app, by = V.who(r.created_by);
  const last: Maybe[] = [
    r.mill_id && V.snaps.length > 1 && { label: t('millL'), value: V.snapOf(r.mill_id)?.name || '' },
    { label: t('writtenL'), value: [f.when(r.created_at), r.replaces && by ? t('fixedBy')(t('okBy')(by)) : by].filter(Boolean).join(', ') },
  ];
  return [...DETAILS[table](app, r), ...last].filter((x): x is Detail => !!x);
}

/** Who may delete each kind. The database checks it again. */
const HIDE: Record<OpenTable, M.Can> = {
  paddy_purchases: 'hide', milling_runs: 'hide', sales: 'hide', expenses: 'hide', advances: 'advancesAdd', orders: 'ordersAdd', cash_counts: 'settings', stock_adjustments: 'adjust',
};
/** What opens to write a record down again: the steps it was recorded with, or its form. */
const FIX: Partial<Record<OpenTable, (id: Id) => SheetContent>> = {
  paddy_purchases: (id) => ({ kind: 'flow', flow: 'buy', fix: { table: 'paddy_purchases', id } }), milling_runs: (id) => ({ kind: 'flow', flow: 'mill', fix: { table: 'milling_runs', id } }),
  sales: (id) => ({ kind: 'flow', flow: 'sell', fix: { table: 'sales', id } }), expenses: (id) => ({ kind: 'form', form: 'expense', id }),
};
/** What this person may do with a record. Nothing while it still waits on this phone, or once part of it is paid. */
export function mayDo({ V, data, t }: App, table: OpenTable, r: AnyRecord & { paid?: boolean }) {
  const mill = r.mill_id ?? null, there = !r._pending && !r._old;
  const parts = M.partsOf(data).has(r.id), change = there && !r.paid && !parts;
  const boss = mill ? V.canAt(mill, HIDE[table]) : V.canSee(HIDE[table]);
  return {
    hide: change && boss,
    fix: change && boss ? FIX[table]?.(r.id) ?? null : null,
    /** Why it cannot be changed now, and what to do about it. */
    why: !there || change && boss || !FIX[table] ? '' : !boss ? t('wrongAsk') : t(r.paid ? 'paidLocked' : 'partLocked'),
  };
}
