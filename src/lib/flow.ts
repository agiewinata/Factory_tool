// One record being typed in the add-a-record sheet: a truck, a purchase, a milling result or a sale.
// Its starting values, the rules of each step, and saving it. No screens here: those are in components/record.
import { queue } from './outbox';
import { saved } from './storage';
import { uuid } from './sync';
import type { ReceiptKind, ReceiptRecord } from './files';
import type { App, FlowKind } from './store';
import type { Buyer, Farmer, Id, Item, Lang } from './types';
import type { Can, MillSnapshot, OrderRow } from './model';

/** The numbers that are typed on the keypad, one per step. */
export type NumberKey = 'kg' | 'moisture' | 'rice' | 'price';
/** The boxes on the last step that may stay empty. */
export type ExtraKey = 'deduction' | 'broken' | 'bran' | 'husk' | 'head';

/** Everything typed so far. Numbers stay text ("22,4") until they are used. */
export interface Flow {
  kind: FlowKind;
  step: number; // counts from 1
  mill: Id | undefined;
  who: Id | null; // a farmer or buyer we already know
  whoName: string; // what stands in the name box
  phone: string;
  plate: string;
  gate: Id | null; // the waiting truck this paddy came from
  item: Item; // what is sold
  kg: string; // paddy bought or milled, or what is sold
  moisture: string;
  rice: string;
  price: string;
  extra: Record<ExtraKey, string>;
  advance: string | null; // kept back for the farmer's advance; null: as much as possible
  order: Id | '' | undefined; // undefined: the first open order; '': not for an order
  photo: string;
  photoBusy: boolean;
  err: string; // the red line above the button
}
/** What every step gets: what was typed, the mill's numbers of today, and how to change what was typed. */
export interface StepProps { flow: Flow; s: MillSnapshot; change: (patch: Partial<Flow>) => void }

// ------------------------------------------------------------ the steps

const STEPS: Record<Lang, Record<FlowKind, string[]>> = {
  id: { truck: ['Truk'], buy: ['Petani', 'Berat', 'Kadar air', 'Harga', 'Cek'], mill: ['Petani', 'Gabah', 'Beras', 'Cek'], sell: ['Pembeli', 'Berat', 'Harga', 'Cek'] },
  en: { truck: ['Truck'], buy: ['Farmer', 'Weight', 'Moisture', 'Price', 'Check'], mill: ['Farmer', 'Paddy', 'Rice', 'Check'], sell: ['Buyer', 'Weight', 'Price', 'Check'] },
};
/** The names of the steps, shown at the top of the sheet. */
export const stepNames = (kind: FlowKind, lang: Lang) => STEPS[lang][kind];

// Step 1 asks who, the last step checks everything, and the steps between ask one number each.
const NUMBERS: Record<FlowKind, NumberKey[]> = { truck: [], buy: ['kg', 'moisture', 'price'], mill: ['kg', 'rice'], sell: ['kg', 'price'] };
/** The number this step asks for, if it asks for one. */
export const numberAsked = (flow: Flow): NumberKey | undefined => NUMBERS[flow.kind][flow.step - 2];

/** What someone must be allowed to do at a mill to record this. */
const NEEDS: Record<FlowKind, Can> = { truck: 'buy', buy: 'buy', mill: 'mill', sell: 'sell' };
export const millsFor = ({ V }: App, kind: FlowKind) => V.millsWhere(NEEDS[kind]);

/** A new, empty record. `keep` holds what is already known, like the truck that is weighed. */
export function newFlow(app: App, kind: FlowKind, keep: Partial<Flow> = {}): Flow {
  const { S, V, data } = app;
  const mills = millsFor(app, kind);
  const mill = mills.some((m) => m.id === S.mill) ? S.mill! : mills[0]?.id;
  const terms = V.snapOf(mill)?.terms;
  const lastPrice = (rows: { mill_id: Id; created_at: string; price_per_kg: number }[]) =>
    rows.filter((r) => r.mill_id === mill).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]?.price_per_kg;
  const price = kind === 'buy' ? String(lastPrice(data.buys) || Math.round(terms?.paddy || 7500))
    : kind === 'sell' ? String(lastPrice(data.sales.filter((r) => (r.item || 'rice') === 'rice')) || Math.round(terms?.sell || 12900)) : '';
  return {
    kind, step: 1, mill, who: null, whoName: '', phone: '', plate: '', gate: null, item: 'rice', kg: '', moisture: '', rice: '', price,
    extra: { deduction: '', broken: '', bran: '', husk: '', head: '' }, advance: null, order: undefined, photo: '', photoBusy: false, err: '', ...keep,
  };
}

// ------------------------------------------------------------ typing

/** A typed number: "22,4" is 22.4, and nothing is 0. */
export const num = (s: string | null | undefined) => parseFloat(String(s ?? '').replace(',', '.')) || 0;

/** One tap on the keypad. Moisture takes one decimal; the other numbers are whole, up to 7 digits. */
export function typeKey(flow: Flow, key: string): Flow {
  const asked = numberAsked(flow);
  if (!asked) return flow;
  const decimal = asked === 'moisture';
  let v = flow[asked];
  if (key === '⌫') v = v.slice(0, -1);
  else if (key === ',') { if (!v.includes(',')) v = (v || '0') + ','; }
  else if (!(decimal && v.includes(',') && v.split(',')[1].length >= 1) && v.replace(',', '').length < (decimal ? 3 : 7)) v = (v === '0' ? '' : v) + key;
  return { ...flow, err: '', [asked]: v };
}

/** The people to pick from: buyers for a sale, farmers for the rest. */
export const peopleFor = ({ data }: App, kind: FlowKind): (Farmer | Buyer)[] => (kind === 'sell' ? data.buyers : data.farmers);
/** Someone types in the name box: a name we know picks that person. */
export function typeName(app: App, flow: Flow, whoName: string): Partial<Flow> {
  const name = whoName.trim().toLowerCase();
  return { whoName, who: peopleFor(app, flow.kind).find((p) => p.name.toLowerCase() === name)?.id ?? null };
}
/** A tap on a waiting truck picks it with its farmer; another tap lets it go. */
export function pickTruck({ V, data }: App, flow: Flow, id: Id): Partial<Flow> {
  if (flow.gate === id) return { gate: null };
  const farmer = V.gate.find((v) => v.id === id)?.farmer_id;
  return farmer ? { gate: id, who: farmer, whoName: data.farmers.find((x) => x.id === farmer)?.name || '' } : { gate: id };
}
/** The farmer's or buyer's name for the last step and the "saved" line. */
export const whoIs = (app: App, flow: Flow) => (flow.who ? peopleFor(app, flow.kind).find((p) => p.id === flow.who)?.name || '' : flow.whoName.trim());

// ------------------------------------------------------------ the sums on the last step

/** How much of a purchase goes to pay off the farmer's advance: what was typed, or all it can. */
export function advTake(typed: string | null, left: number, total: number) {
  const want = typed == null || typed === '' ? left : Math.round(num(typed));
  return Math.max(0, Math.min(left, total, want));
}
/** A purchase in numbers. `left` is what the farmer still owes on advances, `take` the part this purchase pays off. */
export function buySums({ V }: App, flow: Flow) {
  const weight = num(flow.kg), deduction = num(flow.extra.deduction), price = num(flow.price);
  const total = Math.round((weight - deduction) * price);
  const left = flow.who ? V.advLeft.get(flow.who)?.left || 0 : 0;
  return { weight, deduction, price, total, left, take: advTake(flow.advance, left, total) };
}
/** Rice out of paddy in percent, and whether that is about as good as this mill usually does. */
export function yieldOf(flow: Flow, usual: number | null) {
  const paddy = num(flow.kg), rice = num(flow.rice), pct = paddy ? (rice / paddy) * 100 : 0;
  return { paddy, rice, pct, good: usual == null || pct >= usual - 0.5 };
}
/** Open orders of the buyer and item being sold, at this mill. */
export const openOrdersFor = ({ V }: App, flow: Flow): OrderRow[] =>
  (flow.who ? V.orders.filter((o) => !o.done && o.mill_id === flow.mill && o.buyer_id === flow.who && o.item === flow.item) : []);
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
    if (kind === 'sell' && kg > Math.max(0, V.snapOf(flow.mill)?.stock[flow.item] ?? 0) + 0.05) return t('stockLow');
    if (kg > (kind === 'buy' ? 100000 : 200000)) return t('tooBig');
  }
  if (asked === 'moisture' && (moisture <= 0 || moisture > 40)) return isId ? 'Kadar air harus antara 0 dan 40%.' : 'Moisture must be between 0 and 40%.';
  if (asked === 'rice' && num(flow.rice) > kg) return t('riceMore');
  if (asked === 'price' && num(flow.price) > 100000) return t('tooBig');
  return '';
}

// ------------------------------------------------------------ saving

/** A saved record: the sentence for the "saved" screen, and its receipt when it has one. */
export interface SavedRecord { message: string; receipt?: { kind: ReceiptKind; r: ReceiptRecord } }
type Outcome = SavedRecord | { error: string };

/** Puts the record in the outbox on this phone, or says what is wrong with it. */
export function saveFlow(app: App, flow: Flow): Outcome {
  const s = app.V.snapOf(flow.mill);
  if (!s) return { error: app.t('noPermission') };
  return { truck: saveTruck, buy: saveBuy, mill: saveMilling, sell: saveSale }[flow.kind](app, flow, s);
}

/** Makes the farmer or buyer first when the name is new. Returns their id. */
function personId(app: App, flow: Flow): Id | null {
  if (flow.who) return flow.who;
  const org = app.S.orgId!, name = flow.whoName.trim();
  if (!name) return null;
  const found = peopleFor(app, flow.kind).find((p) => p.name.toLowerCase() === name.toLowerCase());
  return found ? found.id : queue(org, flow.kind === 'sell' ? 'buyers' : 'farmers', { org_id: org, name, phone: flow.phone.trim() || null });
}

function saveTruck(app: App, flow: Flow, s: MillSnapshot): Outcome {
  const { S, t } = app, plate = flow.plate.trim().toUpperCase();
  if (!plate) return { error: t('plateNeeded') };
  queue(S.orgId!, 'gate_visits', { mill_id: s.id, plate, farmer_id: personId(app, flow), arrived_at: new Date().toISOString() });
  return { message: t('savedMsg').truck({ plate, mill: s.name }) };
}

function saveBuy(app: App, flow: Flow, s: MillSnapshot): Outcome {
  const { S, t, f, isId } = app, { weight, deduction, price, total, left, take } = buySums(app, flow);
  if (deduction < 0 || deduction >= weight) return { error: isId ? 'Potongan harus kurang dari berat.' : 'The deduction must be less than the weight.' };
  if (left > 0 && num(flow.advance) < 0) return { error: t('badValue') };
  if (flow.photoBusy) return { error: t('loading') };
  if (!flow.photo && s.mill.need_photo) return { error: t('photoNeed') };
  const id = uuid(), photo = flow.photo ? { path: `${s.id}/${id}.jpg`, data: flow.photo } : null;
  const row = {
    id, mill_id: s.id, farmer_id: personId(app, flow)!, gate_visit_id: flow.gate, gross_kg: weight, moisture_pct: num(flow.moisture), deduction_kg: deduction,
    price_per_kg: Math.round(price), advance_rp: take, ...(photo ? { photo: photo.path } : {}),
  };
  queue(S.orgId!, 'paddy_purchases', row, { net_kg: weight - deduction, total_rp: total, created_by: S.user?.id || null }, photo ? { photo } : {});
  // The weighed truck leaves the queue now; the server hears about it once the purchase is sent.
  if (flow.gate) saved.set('giling:gatedone', [...saved.get<Id[]>('giling:gatedone', []), flow.gate]);
  return {
    message: t('savedMsg').buy({ kg: weight - deduction, who: whoIs(app, flow), mill: s.name }, f),
    receipt: { kind: 'buy', r: { ...row, paid: false, created_at: new Date().toISOString() } },
  };
}

function saveMilling(app: App, flow: Flow, s: MillSnapshot): Outcome {
  const { S, t, f, isId } = app, { paddy, rice, pct } = yieldOf(flow, null), { broken, bran, husk, head } = flow.extra;
  const byproducts = { broken_kg: num(broken), bran_kg: num(bran), husk_kg: num(husk) };
  if (rice + byproducts.broken_kg + byproducts.bran_kg + byproducts.husk_kg > paddy) return { error: isId ? 'Beras, menir, dedak dan sekam tidak boleh lebih dari gabah.' : 'Rice, broken, bran and husk cannot add up to more than the paddy.' };
  if (num(head) < 0 || num(head) > 100) return { error: isId ? 'Beras kepala antara 0 dan 100%.' : 'Head rice must be between 0 and 100%.' };
  queue(S.orgId!, 'milling_runs', { mill_id: s.id, farmer_id: personId(app, flow), paddy_kg: paddy, rice_kg: rice, ...byproducts, head_rice_pct: head === '' ? null : num(head) });
  return { message: t('savedMsg').mill({ kg: rice, y: pct, mill: s.name }, f) };
}

function saveSale(app: App, flow: Flow, s: MillSnapshot): Outcome {
  const { S, t, f } = app, open = openOrdersFor(app, flow), order = orderPicked(flow, open);
  const row = {
    mill_id: s.id, buyer_id: personId(app, flow)!, item: flow.item, kg: num(flow.kg), price_per_kg: Math.round(num(flow.price)),
    order_id: open.some((o) => o.id === order) ? order : null,
  };
  const id = queue(S.orgId!, 'sales', row);
  return {
    message: t('savedMsg').sell({ kg: row.kg, who: whoIs(app, flow), mill: s.name }, f),
    receipt: { kind: 'sell', r: { ...row, id, paid: false, created_at: new Date().toISOString() } },
  };
}
