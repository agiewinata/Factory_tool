// The sums on the last step of a record, and the rules: what is not allowed, and a price that looks like a typing mistake.
import { lastPrice, num, numberAsked, type Flow } from './flow';
import type { MillSnapshot, OrderRow } from './model';
import type { App } from './store';
import type { Id } from './types';

// ------------------------------------------------------------ the sums

/** How much of a purchase goes to pay off the farmer's advance: what was typed, or all it can. */
export function advTake(typed: string | null, left: number, total: number) {
  const want = typed == null || typed === '' ? left : Math.round(num(typed));
  return Math.max(0, Math.min(left, total, want));
}
/** A purchase in numbers. `left` is what the farmer still owes on advances, `take` the part this purchase pays off. */
export function buySums({ V }: App, flow: Flow) {
  const weight = num(flow.kg), deduction = num(flow.extra.deduction), price = num(flow.price);
  const total = Math.max(0, Math.round((weight - deduction) * price));
  // A purchase that is written down again first gives back what the wrong one kept for the advance.
  const back = flow.wrong && flow.wrong.farmer_id === flow.who ? Number(flow.wrong.advance_rp || 0) : 0;
  const left = flow.who ? (V.advLeft.get(flow.who)?.left || 0) + back : 0;
  return { weight, deduction, price, total, left, take: advTake(flow.advance, left, total) };
}
/** Rice out of paddy in percent, and whether that is about as good as this mill usually does. */
export function yieldOf(flow: Flow, usual: number | null) {
  const paddy = num(flow.kg), rice = num(flow.rice), pct = paddy ? (rice / paddy) * 100 : 0;
  return { paddy, rice, pct, good: usual == null || pct >= usual - 0.5 };
}
/** What this buyer still owes, and whether this sale would take them over the limit that the owner set. */
export function creditOf({ V }: App, flow: Flow): { owes: number; limit: number | null; over: boolean } {
  const buyer = V.buyers.find((b) => b.id === flow.who), limit = buyer?.limit_rp == null ? null : Number(buyer.limit_rp), owes = buyer?.owes ?? 0;
  return { owes, limit, over: limit != null && !flow.wrong && owes + Math.round(num(flow.kg) * num(flow.price)) > limit };
}
/** What there is to sell. A sale that is written down again first gives back what it took. */
const inStore = ({ item, wrong }: Flow, s: MillSnapshot | undefined) => Math.max(0, s?.stock[item] ?? 0) + ((wrong?.item || 'rice') === item ? Number(wrong?.kg || 0) : 0);

/** Open orders of the buyer and item being sold, at this mill. */
export const openOrdersFor = ({ V }: App, flow: Flow): OrderRow[] =>
  (flow.who ? V.orders.filter((o) => (!o.done || o.id === flow.wrong?.order_id) && o.buyer_id === flow.who && o.item === flow.item) : []);
/** The order this sale counts for: the first open one until someone picks another. '' means none. */
export const orderPicked = (flow: Flow, open: OrderRow[]): Id | '' => (flow.order === undefined ? open[0]?.id || '' : flow.order);
export const orderLabel = ({ f, isId }: App, o: OrderRow) =>
  `${o.due_on ? f.dateShort(String(o.due_on).slice(0, 10)) + ' · ' : ''}${f.fmt(o.leftKg)} kg ${isId ? 'lagi' : 'left'}`;

// ------------------------------------------------------------ the rules

/** Checks a step before moving on. Returns what is wrong, or ''. */
export function checkStep({ V, t, isId }: App, flow: Flow): string {
  const { kind } = flow, asked = numberAsked(flow), kg = num(flow.kg), moisture = num(flow.moisture);
  if (flow.step === 1 && kind !== 'mill' && !flow.who && !flow.whoName.trim()) return t('nameNeeded');
  if (asked === 'kg') {
    if (kind === 'sell' && kg > inStore(flow, V.snap) + 0.05) return t('stockLow');
    if (kg > (kind === 'buy' ? 100000 : 200000)) return t('tooBig');
  }
  if (asked === 'moisture' && (moisture <= 0 || moisture > 40)) return isId ? 'Kadar air harus antara 0 dan 40%.' : 'Moisture must be between 0 and 40%.';
  if (asked === 'rice' && num(flow.rice) > kg) return t('riceMore');
  if (asked === 'price' && num(flow.price) > 100000) return t('tooBig');
  return '';
}

const LAST: Record<Flow['kind'], (app: App, flow: Flow, s: MillSnapshot) => string | false> = {
  truck: ({ t }, flow) => !flow.plate.trim() && t('plateNeeded'),
  buy: (app, flow, s) => {
    const { t, isId } = app, { weight, deduction, left } = buySums(app, flow);
    return ((deduction < 0 || deduction >= weight) && (isId ? 'Potongan harus kurang dari berat.' : 'The deduction must be less than the weight.'))
      || (left > 0 && num(flow.advance) < 0 && t('badValue')) || (flow.photoBusy && t('loading')) || (!flow.photo && !!s.mill.need_photo && t('photoNeed'));
  },
  mill: ({ isId }, flow) => {
    const { broken, bran, husk, head } = flow.extra, { paddy, rice } = yieldOf(flow, null);
    return (rice + num(broken) + num(bran) + num(husk) > paddy && (isId ? 'Beras, menir, dedak dan sekam tidak boleh lebih dari gabah.' : 'Rice, broken, bran and husk cannot add up to more than the paddy.'))
      || ((num(head) < 0 || num(head) > 100) && (isId ? 'Beras kepala antara 0 dan 100%.' : 'Head rice must be between 0 and 100%.'));
  },
  sell: (app, flow) => creditOf(app, flow).over && !app.V.canSee('credit') && app.t('overErr'),
};
/** Checks the last step before saving. Returns what is wrong, or ''. */
export const checkLast = (app: App, flow: Flow, s: MillSnapshot) => LAST[flow.kind](app, flow, s) || '';

/** What a kilo usually costs here: the average of 30 days, or the government's price when nothing was recorded yet. */
const usualPrice = (app: App, flow: Flow, { terms, mill }: MillSnapshot) =>
  Number(flow.kind === 'buy' ? terms.paddy ?? mill.hpp_per_kg : flow.item === 'rice' ? terms.sell ?? mill.het_per_kg : lastPrice(app, flow)) || null;
/** A price more than 30% above or below the usual one is probably a zero too many or too few: then this gives the usual price. */
export function oddPrice(app: App, flow: Flow, s: MillSnapshot): number | null {
  if (flow.kind !== 'buy' && flow.kind !== 'sell') return null;
  const usual = usualPrice(app, flow, s);
  return usual && Math.abs(num(flow.price) / usual - 1) > 0.3 ? usual : null;
}
