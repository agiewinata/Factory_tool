// The office of a sample mill: orders, advances to farmers, running costs, the cash box, machines, permits and tax.
import type { Id } from '../types';
import type { Book } from './book.ts';
import { COSTS, CREDIT, LIMIT, ricePrice, SETTINGS } from './facts.ts';

/** Something to do at some hour, if it is `needed` by then. */
export type Task = [hour: number, run: (hour: number) => void, needed?: () => boolean];

// ------------------------------------------------------------ orders

export interface Delivery { buyer: number; kg: number; price: number; order: Id }

/** Writes the orders down, and gives back what has to be delivered on a day. */
export function takeOrders(book: Book): (ago: number) => Delivery[] {
  const orders = book.facts.orders.map(({ buyer, kg, ago, due, sent }) => {
    const created_at = book.time(book.workday(ago), 9.7), price = Math.round((ricePrice(ago) + book.facts.rice) / 25) * 25;
    const { id } = book.add('orders', 'manager', created_at, { mill_id: book.millId, buyer_id: book.buyers[buyer], item: 'rice', kg, price_per_kg: price, due_on: book.day(-due), created_at });
    return { buyer, price, order: id, sent };
  });
  return (today) => orders.flatMap(({ sent, ...order }) => sent.filter(([ago]) => book.workday(ago) === today).map(([, kg]) => ({ ...order, kg })));
}

// ------------------------------------------------------------ advances to farmers

export const advances = (book: Book, today: number): Task[] => book.facts.advances.filter(([, ago]) => book.workday(ago) === today).map(([farmer, , amount]) => [10.6, (hour) => {
  const farmer_id = book.farmers[farmer], owes = book.owes.get(farmer_id) ?? 0, lent = Math.max(amount, -owes);
  if (!lent) return;
  book.add('advances', 'manager', book.time(today, hour), {
    farmer_id, mill_id: book.millId, kind: lent > 0 ? 'give' : 'repay', amount_rp: Math.abs(lent), given_on: book.day(today), how: 'cash',
  });
  book.owes.set(farmer_id, owes + lent);
  book.cash -= lent;
}]);

// ------------------------------------------------------------ running costs and the cash box

export function costs(book: Book, ago: number): Task[] {
  // A bill for a Sunday is paid the day before, when somebody is there.
  const spent_on = book.day(ago), dates = [ago, ago - 1].filter((k) => k >= 0 && book.workday(k) === ago).map(book.day);
  const today = { week: [new Date(`${spent_on}T12:00:00Z`).getUTCDay()], month: dates.map((date) => Number(date.slice(8))) };
  return COSTS.filter(({ on, day }) => day.some((d) => today[on].includes(d))).map(({ kind, hour, from, to, how, note }) => [hour, () => {
    const amount_rp = book.sized(book.round(from, to, 50000), 50000);
    book.add('expenses', how === 'cash' ? 'manager' : 'accountant', book.time(ago, hour), { mill_id: book.millId, kind, amount_rp, spent_on, how, note: note[book.lang].replace('#', String(book.facts.workers)) });
    if (how === 'cash') book.cash -= amount_rp;
  }]);
}
/** Counting the cash box: right to the last thousands, unless something is `short`. */
export function countCash(book: Book, ago: number, hour: number, short = 0) {
  const counted_rp = Math.max(0, Math.round(book.cash / 500) * 500 - short + (short ? 0 : book.pick([0, 0, 0, -2000, 1500])));
  book.add('cash_counts', 'accountant', book.time(ago, hour), { mill_id: book.millId, counted_rp });
  book.cash = counted_rp;
}

// ------------------------------------------------------------ things that are set up once

export function setUp(book: Book, machines: { id: Id; name: string }[]) {
  const id = book.lang === 'id', start = book.time(book.days, 6), { orgId: org_id, millId: mill_id, facts } = book;
  book.change('mills', 'owner', start, mill_id, { ...SETTINGS, lat: facts.lat, lon: facts.lon });
  facts.farmers.forEach(([name, village], i) => book.add('farmers', 'clerk', start, { id: book.farmers[i], mill_id, name, village }));
  facts.buyers.forEach(([name, kind], i) => book.add('buyers', 'owner', start, { id: book.buyers[i], mill_id, name, kind, ...(kind === 'distributor' ? { limit_rp: book.sized(CREDIT.limit_rp, 50000000), pay_days: CREDIT.pay_days } : {}) }));
  for (const [item, kg] of Object.entries(book.stock)) book.add('stock_adjustments', 'owner', start, { mill_id, item, kg, note: id ? 'Stok awal' : 'Opening stock', created_at: start });
  book.add('cash_counts', 'accountant', start, { mill_id, counted_rp: book.cash, note: id ? 'Saldo awal' : 'Opening balance' });
  book.add('machines', 'owner', start, { mill_id, name: id ? 'Pengering' : 'Dryer', service_every_days: 45, last_service_on: book.day(12) });
  for (const machine of machines) {
    const ago = book.workday(facts.serviced[machine.name] ?? 10);
    book.change('machines', 'operator', book.time(ago, 16.9), machine.id, { last_service_on: book.day(ago) });
  }
  book.change('mills', 'owner', book.time(40, 20.2), mill_id, { approve_over_rp: LIMIT });
  const permits = [
    { kind: 'env', name: 'SPPL', mill_id, issued_on: book.day(1310) },
    { kind: 'scale', name: id ? 'Tera ulang timbangan' : 'Scale calibration', mill_id, issued_on: book.day(341), expires_on: book.day(-24) },
    { kind: 'land', name: id ? 'PBB tanah dan bangunan' : 'Land and building tax', mill_id, expires_on: book.day(-76) },
  ];
  for (const permit of permits) book.add('permits', 'owner', start, { org_id, ...permit });
}
/** What belongs to the whole company, written down at its first mill: the tax details and the permits of the business itself. */
export function setUpCompany(book: Book) {
  const id = book.lang === 'id', start = book.time(book.days, 6), { orgId: org_id } = book;
  // Billions of sales a month are far above the limit of the 0.5% tax, so this company pays by the normal rules.
  book.change('tax_settings', 'owner', start, org_id, { entity: 'cv', regime: 'normal', registered_on: '2019-03-12', pph25_monthly: 18600000, pph21_monthly: 740000, pph23_monthly: 430000 });
  const permits = [
    { kind: 'nib', name: 'NIB (OSS)', number: '9120001234567' },
    { kind: 'bpjs', name: 'BPJS Ketenagakerjaan', issued_on: book.day(165), expires_on: book.day(-200) },
    { kind: 'halal', name: id ? 'Sertifikat halal' : 'Halal certificate', issued_on: book.day(420) },
    { kind: 'food', name: id ? 'Izin edar beras kemasan (PSAT)' : 'Permit for packed rice (PSAT)', issued_on: book.day(420), expires_on: book.day(-1405) },
  ];
  for (const permit of permits) book.add('permits', 'owner', start, { org_id, ...permit });
}
/** Two trucks that wait at the gate right now, and (when others than the owner write things down) a repair above the limit that waits for a yes. */
export function rightNow(book: Book) {
  const minutesAgo = (k: number) => new Date(book.now - k * 60000).toISOString(), lastDay = book.workday(1), mill_id = book.millId;
  for (const [plate, farmer, ago] of [['8602 RA', 0, 38], ['9134 PB', 6, 12]] as const) {
    book.add('gate_visits', 'clerk', minutesAgo(ago), { mill_id, plate: `${book.facts.plate} ${plate}`, farmer_id: book.farmers[farmer], arrived_at: minutesAgo(ago) });
  }
  if (!book.hasStaff) return;
  if (book.facts.size === 1) book.add('expenses', 'manager', book.time(lastDay, 14.2), { mill_id, kind: 'repair', amount_rp: 41500000, spent_on: book.day(lastDay), how: 'transfer', note: 'Motor dan inverter pemutih' });
  for (const { by, ago, hour, due, reply, done, urgent = false, ...words } of book.facts.written) {
    const at = book.time(book.workday(ago), hour), later = book.time(book.workday(ago), hour + 1.3);
    const { id } = book.add('notices', by, at, { mill_id, ...words, urgent, due_on: due == null ? null : book.day(-due), author: book.facts.staff[by] });
    if (reply) book.change('notices', 'owner', later, id, { reply, replied_at: later });
    if (done) book.change('notices', 'owner', later, id, { done_at: later, done_by: book.facts.staff.owner });
  }
}
