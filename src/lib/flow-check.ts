// The sums on the last step of a record, and the rules: what is not allowed, and what is allowed but looks like a typing mistake.
import { dayKey, type MillSnapshot, type OrderRow } from './model';
import { lastPrice, num, numberAsked, stepOf, whoOpen, type Flow, type NumberKey } from './flow';
import { waNumber } from './receipt';
import type { App } from './store';
import type { Id } from './types';

/** How much of a purchase goes to pay off the farmer's advance: what was typed, or all it can. */
export function advTake(typed: string | null, left: number, total: number) {
  const want = typed == null || typed === '' ? left : Math.round(num(typed));
  return Math.max(0, Math.min(left, total, want));
}
/** A purchase in numbers. `left` is what the farmer still owes on advances, `take` the part this purchase pays off. */
export function buySums({ V }: App, flow: Flow) {
  const weight = num(flow.kg), deduction = num(flow.extra.deduction), price = num(flow.price);
  const total = Math.max(0, Math.round((weight - deduction) * price));
  // Writing a purchase down again first gives back what the wrong one kept for the advance.
  const back = flow.fix && flow.fix.farmer === flow.who ? flow.fix.advance : 0;
  const left = flow.who ? (V.advLeft.get(flow.who)?.left || 0) + back : 0;
  return { weight, deduction, price, total, left, take: advTake(flow.advance, left, total) };
}
/** More rice than this out of 100 kg of paddy does not exist: then a number is wrong. */
const MOST_YIELD = 75;
/** Rice out of paddy in percent, and whether that is about as good as this mill usually does. */
export function yieldOf(flow: Flow, usual: number | null) {
  const paddy = num(flow.kg), rice = num(flow.rice), pct = paddy ? (rice / paddy) * 100 : 0;
  return { paddy, rice, pct, good: pct <= MOST_YIELD && (usual == null || pct >= usual - 0.5) };
}
/** What there is in the warehouse of what goes into the mill or out of the gate. A record that is typed again first gives back what it took. */
export function inStore(flow: Flow, s: MillSnapshot | undefined): number {
  const item = flow.kind === 'mill' ? 'paddy' : flow.item;
  return Math.max(0, s?.stock[item] ?? 0) + (flow.fix?.item === item ? flow.fix.kg : 0);
}
/** Open orders of the buyer and item being sold, at this mill. */
export const openOrdersFor = ({ V }: App, flow: Flow): OrderRow[] =>
  (flow.who ? V.orders.filter((o) => !o.done && o.mill_id === flow.mill && o.buyer_id === flow.who && o.item === flow.item) : []);
/** The order this sale counts for: the first open one until someone picks another. '' means none. */
export const orderPicked = (flow: Flow, open: OrderRow[]): Id | '' => (flow.order === undefined ? open[0]?.id || '' : flow.order);
export const orderLabel = ({ t, f }: App, o: OrderRow) => [o.due_on && f.dateShort(String(o.due_on).slice(0, 10)), t('stillKg')(f.fmt(o.leftKg))].filter(Boolean).join(', ');

// ------------------------------------------------------------ the rules

/** What is wrong with who it is: no name, a name that nobody picked, or half a phone number. */
function badWho({ t }: App, flow: Flow, needed: boolean): string {
  if (needed && !flow.whoName.trim()) return t('nameNeeded');
  if (whoOpen(flow)) return t('pickName');
  return flow.fresh && flow.phone.trim() && !waNumber(flow.phone) ? t('phoneBad') : '';
}
/** Checks a step before moving on. Returns what is wrong, or ''. */
export function checkStep(app: App, flow: Flow): string {
  const { V, t } = app, { kind } = flow, asked = numberAsked(flow), kg = num(flow.kg), moisture = num(flow.moisture);
  if (flow.step === 1) return badWho(app, flow, kind !== 'mill');
  if (asked === 'kg') {
    if (kind === 'sell' && kg > inStore(flow, V.snapOf(flow.mill)) + 0.05) return t('stockLow');
    if (kg > (kind === 'buy' ? 100000 : 200000)) return t('tooBig');
  }
  if (asked === 'moisture' && (moisture <= 0 || moisture > 40)) return t('moistBad');
  if (asked === 'rice' && num(flow.rice) > kg) return t('riceMore');
  if (asked === 'price' && num(flow.price) > 100000) return t('tooBig');
  return '';
}

const LAST: Record<Flow['kind'], (app: App, flow: Flow, s: MillSnapshot) => string | false> = {
  truck: (app, flow) => (flow.plate.trim() ? badWho(app, flow, false) : app.t('plateNeeded')),
  buy: (app, flow, s) => {
    const { t } = app, { weight, deduction, left } = buySums(app, flow);
    return ((deduction < 0 || deduction >= weight) && t('deductionBad')) || (left > 0 && num(flow.advance) < 0 && t('badValue'))
      || (flow.photoBusy && t('loading')) || (!flow.photo && !!s.mill.need_photo && t('photoNeed'));
  },
  mill: ({ t }, flow) => {
    const { broken, bran, husk, head } = flow.extra, { paddy, rice } = yieldOf(flow, null);
    return (rice + num(broken) + num(bran) + num(husk) > paddy && t('outMoreThanIn')) || ((num(head) < 0 || num(head) > 100) && t('headBad'));
  },
  sell: () => false,
};
/** Checks the last step before saving. Returns what is wrong, or ''. */
export const checkLast = (app: App, flow: Flow, s: MillSnapshot) => LAST[flow.kind](app, flow, s) || '';

/** May this person write it down as paid straight away? A big payment waits for the owner's yes first. */
export function mayPayNow(app: App, flow: Flow): boolean {
  const { V } = app, mill = flow.mill ?? null;
  if (flow.kind === 'sell') return V.canAt(mill, 'payBuyer');
  const { total, take } = buySums(app, flow);
  return flow.kind === 'buy' && V.canAt(mill, 'payFarmer') && (V.owner || !V.limit || total - take <= V.limit);
}

/** Something that is probably a typing mistake: the step to look at, and why. */
export interface Odd { step: number; text: string }
type Look = (app: App, flow: Flow, s: MillSnapshot) => string | false;
/** Far from the usual price: more than 30% above or below it. */
const farOff = (price: number, usual: number | null) => usual != null && usual > 0 && Math.abs(price / usual - 1) > 0.3;
const ODD: Record<Flow['kind'], Partial<Record<NumberKey, Look>>> = {
  truck: {},
  buy: {
    kg: ({ data, t, f }, flow) => {
      const kg = num(flow.kg), today = dayKey(Date.now());
      const twice = data.buys.some((r) => !r.deleted_at && r.id !== flow.fix?.id && r.farmer_id === flow.who && Number(r.gross_kg) === kg && dayKey(r.created_at) === today);
      return twice ? t('oddTwice')(f.fmt(kg)) : kg > 30000 && t('oddWeight')(f.fmt(kg));
    },
    moisture: ({ t }, flow) => (num(flow.moisture) > 30 || num(flow.moisture) < 10) && t('oddMoist')(flow.moisture),
    price: ({ t, f }, flow, s) => farOff(num(flow.price), s.terms.paddy) && t('oddPrice')(f.rp(num(flow.price)), f.rp(s.terms.paddy)),
  },
  mill: {
    kg: ({ t, f }, flow, s) => num(flow.kg) > inStore(flow, s) + 0.05 && t('oddStock')(f.kilos(Math.round(inStore(flow, s)))),
    rice: ({ t, f }, flow) => { const { pct } = yieldOf(flow, null); return (pct > MOST_YIELD || pct < 45) && t('oddYield')(f.pct(pct)); },
  },
  sell: {
    kg: (app, flow) => {
      const open = openOrdersFor(app, flow), order = !flow.fix && open.find((o) => o.id === orderPicked(flow, open)), over = order ? num(flow.kg) - order.leftKg : 0;
      return over > 0.05 && app.t('oddOrder')(app.f.kilos(over));
    },
    price: (app, flow, s) => {
      const { t, f } = app, price = num(flow.price), usual = flow.item === 'rice' ? s.terms.sell : Number(lastPrice(app, flow)) || null;
      return farOff(price, usual) && t('oddPrice')(f.rp(price), f.rp(usual));
    },
  },
};
export function oddities(app: App, flow: Flow, s: MillSnapshot): Odd[] {
  return (Object.entries(ODD[flow.kind]) as [NumberKey, Look][])
    .map(([key, look]) => ({ step: stepOf(flow.kind, key), text: look(app, flow, s) }))
    .filter((x): x is Odd => !!x.text);
}
