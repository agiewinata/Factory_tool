// What happens at the scale of a sample mill: paddy comes in, is milled, and rice and by-products go out.
import type { Id, Item } from '../types';
import type { Book } from './book.ts';
import { BESIDES, LIMIT, paddyPrice, ricePrice } from './facts.ts';
import type { Odd } from './mills.ts';
import { fromScale, measure } from './work.ts';

const PLATES = ['8124 KQ', '9031 DF', '8460 LB', '9377 GN', '8715 HE', '9208 KM'];
const to = (step: number, x: number) => Math.round(x / step) * step;

/** How soon a farmer comes again: some have a lot of land and stand halfway the line again, others go to the end of it. */
const COMES_BACK = [1, 0.6, 1, 0.8];
/** One of the farmers who came longest ago. */
function nextFarmer({ line, next, farmers }: Book): Id {
  const [farmer] = line.splice(Math.floor(next() * (line.length / 2)), 1);
  line.splice(Math.ceil(line.length * COMES_BACK[farmers.indexOf(farmer) % COMES_BACK.length]), 0, farmer);
  return farmer;
}
/** An advance goes off the farmer's next loads, half a million at a time. */
function takeOff(book: Book, farmer: Id): number {
  const owes = book.owes.get(farmer) ?? 0, taken = book.maybe(0.35) ? Math.min(owes, 500000 * book.round(1, 3)) : 0;
  book.owes.set(farmer, owes - taken);
  return taken;
}
/** The truck at the gate, a quarter of an hour before it was weighed. */
function truck(book: Book, ago: number, hour: number, farmer_id: Id): Id {
  const { id } = book.add('gate_visits', 'clerk', book.time(ago, hour - 0.3), { mill_id: book.millId, plate: `${book.facts.plate} ${book.pick(PLATES)}`, farmer_id, arrived_at: book.time(ago, hour - 0.3) });
  book.change('gate_visits', 'clerk', book.time(ago, hour), id, { done_at: book.time(ago, hour) });
  return id;
}


/** Buys a load of paddy: like the others, or with its own weight, too dear, typed wrongly at first (`typed`), or written down twice. A small one is paid from the cash box, a truck by transfer within three days. */
export function buyPaddy(book: Book, ago: number, hour: number, { gross, dearer = 1, typed, twice }: NonNullable<Odd['load']> = {}) {
  const small = !gross && book.maybe(0.3), farmer_id = nextFarmer(book), created_at = book.time(ago, hour);
  const gross_kg = gross ?? book.sized(small ? book.round(700, 1900) : book.round(2800, 6200), 5), moisture_pct = +book.between(19, 25.4).toFixed(1);
  const deduction_kg = Math.round(gross_kg * (0.008 + Math.max(0, moisture_pct - 22) * 0.004)), net = gross_kg - deduction_kg;
  const price_per_kg = to(25, (paddyPrice(ago) + book.facts.paddy + (22.5 - moisture_pct) * 35 + book.between(-40, 40)) * dearer);
  const advance_rp = takeOff(book, farmer_id), left = net * price_per_kg - advance_rp, inCash = small && book.cash - left > book.sized(6000000);
  const load = {
    mill_id: book.millId, farmer_id, gross_kg, moisture_pct, deduction_kg, price_per_kg, advance_rp, created_at, ...fromScale(book, ago),
    ...(ago < 2 ? { gate_visit_id: truck(book, ago, hour, farmer_id) } : {}), ...(inCash ? { paid: true, paid_how: 'cash' } : {}),
  };
  const wrong = typed && book.add('paddy_purchases', 'clerk', created_at, { ...load, gross_kg: typed });
  const { id } = wrong ? book.add('paddy_purchases', 'manager', book.time(ago, hour + 0.4), { ...load, replaces: wrong.id }) : book.add('paddy_purchases', 'clerk', created_at, load);
  if (twice) removeAgain(book, ago, hour, { ...load, advance_rp: 0, paid: false });
  book.stock.paddy += net;
  if (inCash) book.cash -= left;
  else payFarmer(book, ago, id, left > LIMIT);
}
/** The same load written down a second time, and deleted when somebody noticed. */
function removeAgain(book: Book, ago: number, hour: number, load: Record<string, unknown>) {
  const { id } = book.add('paddy_purchases', 'clerk', book.time(ago, hour + 0.1), load), deleted_at = book.time(ago, hour + 0.6);
  book.change('paddy_purchases', 'manager', deleted_at, id, { deleted_at });
}
/** The owner says yes to a big payment in the evening; since yesterday that did not happen yet. */
function payFarmer(book: Book, ago: number, id: Id, big: boolean) {
  const wait = book.pick([1, 1, 2, 3]), hour = 9 + book.next() * 7, yes = book.time(ago, 16.3 + book.next());
  if (big && ago < 2) return;
  if (big) book.change('paddy_purchases', 'owner', yes, id, { pay_ok_at: yes });
  book.change('paddy_purchases', 'manager', book.time(ago - wait, hour), id, { paid: true, paid_how: 'transfer' });
}

/** Mills one batch. `missing` is how many kilos of rice too few came out of every 100 kg of paddy. */
export function millBatch(book: Book, ago: number, hour: number, missing = 0) {
  const paddy_kg = Math.min(book.sized(book.round(5200, 7000), 50), to(50, book.stock.paddy - book.sized(1500)));
  if (paddy_kg < book.sized(2000)) return;
  const { farmers } = book.facts, farmer = book.round(0, farmers.length - 1), mixed = book.maybe(0.25), usual = mixed ? 55.3 : farmers[farmer][2];
  const part = (percent: number) => Math.round((paddy_kg * percent) / 100), about = (percent: number) => part(percent * book.between(0.94, 1.06));
  const made = { rice: part(usual + book.between(-0.8, 0.8) - missing), broken: about(BESIDES.broken), bran: about(BESIDES.bran), husk: about(BESIDES.husk) };
  const head_rice_pct = +book.between(84.2, 88.4).toFixed(1);
  const broken_pct = +(100 - head_rice_pct - book.between(1.2, 2)).toFixed(1);
  const { id } = book.add('milling_runs', 'operator', book.time(ago, hour), {
    mill_id: book.millId, farmer_id: mixed ? null : book.farmers[farmer], paddy_kg, rice_kg: made.rice, broken_kg: made.broken, bran_kg: made.bran, husk_kg: made.husk,
    head_rice_pct, broken_pct, created_at: book.time(ago, hour),
  });
  measure(book, ago, hour, { id, broken_pct });
  book.stock.paddy -= paddy_kg;
  for (const [item, kg] of Object.entries(made)) book.stock[item as Item] += kg;
}

interface Goods { item?: Exclude<Item, 'paddy'>; price?: number; order?: Id; /** Nobody paid this one yet. */ open?: boolean }
/** Sells rice, or something else. Shops pay in cash, everyone else by transfer after some days. */
export function sell(book: Book, ago: number, hour: number, buyer: number, wanted: number, { item = 'rice', price, order, open }: Goods = {}) {
  const kg = Math.min(wanted, to(25, book.stock[item] - 200)), isShop = book.facts.buyers[buyer][1] === 'shop', inCash = isShop && book.cash < book.sized(30000000);
  if (kg < 100) return;
  const price_per_kg = price ?? to(25, ricePrice(ago) + book.facts.rice + (isShop ? 100 : -50)), created_at = book.time(ago, hour);
  const { id } = book.add('sales', 'manager', created_at, {
    mill_id: book.millId, buyer_id: book.buyers[buyer], item, kg, price_per_kg, order_id: order ?? null, sheet_id: item === 'rice' && !isShop && ago < 60 ? book.sheet ?? null : null, created_at, ...(inCash ? { paid: true, paid_how: 'cash' } : {}),
  });
  book.stock[item] -= kg;
  if (inCash) { book.cash += kg * price_per_kg; return; }
  if (open) return;
  const wait = item === 'rice' ? book.round(2, 6) : 1;
  book.change('sales', 'accountant', book.time(ago - wait, 10 + book.next() * 5), id, { paid: true, paid_how: 'transfer' });
}
