// One record being typed in the add-a-record sheet: a truck, a purchase, a milling result or a sale.
// Its steps, its starting values and the typing. The sums and rules are in flow-check.ts, saving is in flow-save.ts,
// and the screens are in components/record.
import type { App, FlowKind } from './store';
import type { Buyer, Farmer, How, Id, Item, Lang } from './types';
import type { Can, HistoryRow, MillSnapshot } from './model';

/** The numbers that are typed on the keypad, one per step. */
export type NumberKey = 'kg' | 'moisture' | 'rice' | 'price';
/** The boxes on the last step that may stay empty. */
export type ExtraKey = 'deduction' | 'broken' | 'bran' | 'husk' | 'head';

/** Everything typed so far. Numbers stay text ("22,4") until they are used. */
export interface Flow {
  kind: FlowKind;
  step: number; // counts from 1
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
  /** Numbers that were filled in to begin with, like the last price: the first number typed replaces them. */
  suggested: NumberKey[];
  extra: Record<ExtraKey, string>;
  advance: string | null; // kept back for the farmer's advance; null: as much as possible
  order: Id | '' | undefined; // undefined: the first open order; '': not for an order
  /** What the scale of this mill sent, when the weight comes from there: the load, and the empty truck. */
  reading: Id | null; tare: Id | null;
  sheet: Id | ''; // the quality sheet of the rice that is sold
  photo: string;
  photoBusy: boolean;
  err: string; // the red line above the button
  hop: boolean; // only this one step is being changed; after it comes the last step again
  /** The saved record that was typed wrongly: this one takes its place. */
  wrong: HistoryRow | null;
  paid: How | null; // only for a saved record: how it was paid, or null when it is not paid yet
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
/** The step where a number is typed. */
export const stepOf = (kind: FlowKind, key: NumberKey) => NUMBERS[kind].indexOf(key) + 2;
export const lastStep = (kind: FlowKind) => STEPS.id[kind].length;
/** On to the next step, or back to the last one when only this step was being changed. */
export const onward = ({ kind, step, hop }: Flow): Partial<Flow> => ({ step: hop ? lastStep(kind) : step + 1, hop: false });

/** What someone must be allowed to do to record this. */
export const NEEDS: Record<FlowKind, Can> = { truck: 'buy', buy: 'buy', mill: 'mill', sell: 'sell' };

// ------------------------------------------------------------ the starting values

/** A new, empty record. `keep` holds what is already known, like the truck that is weighed. */
export function newFlow(app: App, kind: FlowKind, keep: Partial<Flow> = {}): Flow {
  return withPrice(app, {
    kind, step: 1, who: null, whoName: '', phone: '', plate: '', gate: null, item: 'rice', kg: '', moisture: '', rice: '', price: '', suggested: ['price'],
    extra: NO_EXTRA, advance: null, order: undefined, reading: null, tare: null, sheet: '', photo: '', photoBusy: false, err: '', hop: false, wrong: null, paid: null, ...keep,
  });
}
/** The last price per kg here of the same thing: what was sold to this buyer first, then to anyone. Paddy has one price for all farmers. */
export function lastPrice({ data }: App, { kind, item, who, wrong }: Flow): number | undefined {
  type Priced = { id: Id; mill_id: Id; created_at: string; price_per_kg: number; deleted_at?: string | null; item?: Item; buyer_id?: Id };
  const all: Priced[] = kind === 'buy' ? data.buys : data.sales;
  const rows = all.filter((r) => !r.deleted_at && r.id !== wrong?.id && (kind === 'buy' || (r.item || 'rice') === item))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (rows.find((r) => who && r.buyer_id === who) ?? rows[0])?.price_per_kg;
}
/** Fills in the last price until someone types one. Never sold or bought before: the box stays empty, because a made-up price would look like a real one. */
export function withPrice(app: App, flow: Flow): Flow {
  if (flow.wrong || !flow.suggested.includes('price')) return flow;
  const last = lastPrice(app, flow);
  return { ...flow, price: last ? String(Math.round(Number(last))) : '' };
}

const NO_EXTRA: Flow['extra'] = { deduction: '', broken: '', bran: '', husk: '', head: '' };
const typed = (v: unknown) => (Number(v) ? String(Number(v)).replace('.', ',') : '');
/** A saved record that was typed wrongly, back in the sheet: it opens on the last step, with everything that was typed. */
export function fixFlow(app: App, kind: FlowKind, r: HistoryRow): Flow {
  return newFlow(app, kind, {
    wrong: r, step: lastStep(kind), suggested: ['kg', 'moisture', 'rice', 'price'],
    who: (kind === 'sell' ? r.buyer_id : r.farmer_id) ?? null, whoName: r.who, gate: r.gate_visit_id ?? null, item: r.item || 'rice',
    kg: typed(r.gross_kg ?? r.paddy_kg ?? r.kg), moisture: typed(r.moisture_pct), rice: typed(r.rice_kg), price: typed(r.price_per_kg),
    extra: { deduction: typed(r.deduction_kg), broken: typed(r.broken_kg), bran: typed(r.bran_kg), husk: typed(r.husk_kg), head: typed(r.head_rice_pct) },
    advance: String(Number(r.advance_rp || 0)), order: r.order_id || '', reading: r.reading_id ?? null, tare: r.tare_id ?? null, sheet: r.sheet_id ?? '', paid: r.paid ? r.paid_how || 'cash' : null,
  });
}

// ------------------------------------------------------------ typing

/** A typed number: "22,4" is 22.4, and nothing is 0. */
export const num = (s: string | null | undefined) => parseFloat(String(s ?? '').replace(',', '.')) || 0;

/** One tap on the keypad. Moisture takes one decimal; the other numbers are whole, up to 7 digits. */
export function typeKey(flow: Flow, key: string): Flow {
  const asked = numberAsked(flow);
  if (!asked) return flow;
  const decimal = asked === 'moisture', fresh = flow.suggested.includes(asked) && key !== '⌫';
  let v = fresh ? '' : flow[asked];
  if (key === '⌫') v = v.slice(0, -1);
  else if (key === ',') { if (!v.includes(',')) v = (v || '0') + ','; }
  else if (!(decimal && v.includes(',') && v.split(',')[1].length >= 1) && v.replace(',', '').length < (decimal ? 3 : 7)) v = (v === '0' ? '' : v) + key;
  // A weight that is typed is not from the scale any more.
  return { ...flow, ...(asked === 'kg' ? { reading: null, tare: null } : {}), err: '', [asked]: v, suggested: flow.suggested.filter((k) => k !== asked) };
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
