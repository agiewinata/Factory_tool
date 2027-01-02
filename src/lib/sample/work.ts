// What a sample mill does besides its own rice: paddy of others, the dryer, quality sheets, the harvests to come, and a scale.
// It draws its chances from a line of its own (book.side), so the rest of the story stays the same.
import { dryWeight } from '../model/drying.ts';
import { kilos, tollResult } from '../model/toll.ts';
import type { Id, TollTerms } from '../types';
import type { Book } from './book.ts';
import { BESIDES } from './facts.ts';
import type { Task } from './office.ts';

// ------------------------------------------------------------ jasa giling

interface Lot { owner: number; kg: number; ago: number; /** How far it came: only brought in, milled, handed back, or paid too. */ upTo: 'in' | 'mill' | 'hand' | 'pay'; id?: Id; run?: Id }
const STAGE = ['in', 'mill', 'hand', 'pay'];
const OLDER_FROM = 15, EVERY = 8;

/** The lots of this mill: the last ones as in mills.ts, and one about every eight days before that. */
export function planLots({ facts, side, days, sized, workday }: Book): Lot[] {
  const { owners, lots } = facts.toll, known = owners.flatMap(([, , terms], i) => (terms ? [i] : []));
  const older = Array.from({ length: Math.max(0, Math.floor((days - 4 - OLDER_FROM) / EVERY)) }, (_, i): Lot => ({ owner: known[i % known.length], kg: sized(side.round(1800, 5200), 10), ago: workday(OLDER_FROM + i * EVERY), upTo: 'pay' }));
  return [...lots.map(([owner, ago, kg, upTo]) => ({ owner, kg, ago: workday(ago), upTo })), ...older];
}
export function tollWork(book: Book, lots: Lot[], today: number): Task[] {
  const { facts, side, time, millId: mill_id, stock } = book;
  const does = (lot: Lot, stage: Lot['upTo'], after: number) => STAGE.indexOf(lot.upTo) >= STAGE.indexOf(stage) && book.workday(Math.max(0, lot.ago - after)) === today;
  return lots.flatMap((lot): Task[] => {
    const [who, kind, agreed] = facts.toll.owners[lot.owner], owner_id = book.owners[lot.owner], terms = agreed && ({ fee_rp: null, fee_pct: null, rice_pct: null, ...agreed } as TollTerms), tasks: Task[] = [];
    if (does(lot, 'in', 0)) tasks.push([7.3 + side.next(), (hour) => {
      const { id } = book.add('toll_lots', 'clerk', time(today, hour), { mill_id, owner_id, paddy_kg: lot.kg, moisture_pct: +side.between(13.2, 14.4).toFixed(1), sacks: Math.round(lot.kg / 52), doc_no: kind === 'bulog' ? `SPK-${1000 + lot.ago}` : null, created_at: time(today, hour), ...fromScale(book, today) });
      lot.id = id;
    }]);
    if (does(lot, 'mill', 1)) tasks.push([11.4 + side.next(), (hour) => {
      if (!lot.id) return;
      const part = (percent: number) => Math.round((lot.kg * percent * side.between(0.97, 1.03)) / 100), made = { rice_kg: part(56.4), broken_kg: part(BESIDES.broken), bran_kg: part(BESIDES.bran), husk_kg: part(BESIDES.husk) };
      lot.run = book.add('toll_runs', 'operator', time(today, hour), { mill_id, lot_id: lot.id, paddy_kg: lot.kg, ...made, created_at: time(today, hour) }).id;
      const { dueKg, keptKg, feeRp } = tollResult({ paddy_kg: lot.kg, rice_kg: made.rice_kg }, terms!)!;
      stock.rice += keptKg;
      if (terms!.extras === 'mill') { stock.broken += made.broken_kg; stock.bran += made.bran_kg; stock.husk += made.husk_kg; }
      Object.assign(lot, { dueKg, feeRp, made });
    }]);
    if (does(lot, 'hand', 2)) tasks.push([14.2 + side.next(), (hour) => {
      const { id: lot_id, dueKg, made } = lot as Lot & { dueKg?: number; made?: Record<string, number> };
      if (!lot_id || !dueKg) return;
      const back = (item: string, kg: number) => book.add('toll_outs', 'manager', time(today, hour), { mill_id, lot_id, item, kg: kilos(kg), taken_by: who, created_at: time(today, hour) });
      back('rice', dueKg);
      if (terms!.extras === 'owner') for (const item of ['broken', 'bran', 'husk']) back(item, made![`${item}_kg`]);
    }]);
    if (does(lot, 'pay', 2)) tasks.push([15.3 + side.next(), (hour) => {
      const { id: lot_id, feeRp } = lot as Lot & { feeRp?: number };
      if (!lot_id || !feeRp) return;
      const how = kind === 'farmer' ? 'cash' : 'transfer';
      book.add('toll_fees', 'accountant', time(today, hour), { mill_id, lot_id, amount_rp: feeRp, how, created_at: time(today, hour) });
      if (how === 'cash') book.cash += feeRp;
    }]);
    return tasks;
  });
}

// ------------------------------------------------------------ the dryer and the quality of a batch

const MEASURED_DAYS = 75;
/** Most batches are measured within the hour. Not the last one of today: that one is still to do. */
export function measure(book: Book, ago: number, hour: number, run: { id: Id; broken_pct: number }) {
  const { side } = book;
  if (ago > MEASURED_DAYS || (!ago && hour > 9.3) || side.maybe(0.25)) return;
  const at = book.time(ago, hour + 0.7), dec = (from: number, to: number, d = 1) => +side.between(from, to).toFixed(d);
  const { id } = book.add('quality_sheets', 'operator', at, {
    mill_id: book.millId, run_id: run.id, toll_run_id: null, water_pct: dec(12.9, 14), broken_pct: run.broken_pct, menir_pct: dec(0.2, 0.7), polish_pct: dec(95, 97.5), other_pct: dec(0.3, 1.2), paddy_grains: 0, dirt_pct: side.maybe(0.1) ? 0.02 : 0, created_at: at,
  });
  if (Date.parse(at) <= book.now) book.sheet = id;
}
/** The dryer runs in the evening and through the night. `lost`: percent that was gone besides water. */
export function dry(book: Book) {
  const { side, facts, time, workday, add, millId: mill_id, sized } = book;
  const load = (wet_kg: number) => ({ mill_id, lot_id: null, how: 'machine', device_id: null as Id | null, wet_kg, wet_pct: +side.between(21.2, 24.8).toFixed(1) });
  for (let ago = Math.min(60, book.days - 2); ago >= 2; ago -= 1) {
    if (workday(ago) !== ago) continue;
    const wet = load(sized(side.round(5200, 7800), 10)), dry_pct = +side.between(13.3, 14.1).toFixed(1), lost = ago === workday(facts.dryLoss ?? -9) ? 3.6 : side.between(0.2, 1.1), created_at = time(ago, 17.8 + side.next()), done_at = time(ago - 1, 4.6 + side.next());
    add('drying_loads', 'operator', done_at, { ...wet, dry_kg: Math.round(dryWeight(wet.wet_kg, wet.wet_pct, dry_pct) * (1 - lost / 100)), dry_pct, fuel: 'diesel', fuel_amount: Math.round((wet.wet_kg / 1000) * side.between(6.1, 7.4)), done_at, created_at });
  }
  const created_at = new Date(book.now - 6.3 * 3600000).toISOString();
  add('drying_loads', 'operator', created_at, { ...load(sized(6400, 10)), wet_pct: 22.6, device_id: book.sensor ?? null, created_at });
}

// ------------------------------------------------------------ set up once: owners, terms, a scale, fields, and an old bill

const SCALE_DAYS = 13;
export function setUpWork(book: Book) {
  const { facts, millId: mill_id, time, day, days, add, sized, side } = book, start = time(days, 6.2);
  facts.toll.owners.forEach(([name, kind, terms], i) => {
    add('toll_owners', 'manager', start, { id: book.owners[i], mill_id, name, kind });
    if (terms) add('toll_terms', 'owner', start, { mill_id, owner_id: book.owners[i], fee_rp: null, fee_pct: null, rice_pct: null, ...terms });
  });
  facts.plantings.forEach(([farmer, area_ha, variety, days_left], i) => {
    const harvest_on = day(-days_left), planted_on = day(104 + (i % 5) - days_left);
    const { id } = add('plantings', 'manager', time(21, 9 + i / 4), { mill_id, farmer_id: book.farmers[farmer], area_ha, variety, planted_on, harvest_on, expected_kg: Math.round((area_ha * side.between(5200, 5800)) / 100) * 100 });
    if (i === 1) book.change('plantings', 'manager', time(book.workday(1), 10.4), id, { called_at: time(book.workday(1), 10.4) });
  });
  const bill = { mill_id, buyer_id: book.buyers[facts.oldBill.buyer], amount_rp: sized(facts.oldBill.rp, 250000), since_on: day(days + 26), note: book.lang === 'id' ? 'Sisa tagihan sebelum memakai Giling' : 'Left from before Giling' };
  // Only where there is more than the owner: a real server wants a file and a scale for these.
  if (!book.hasStaff) { add('debts', 'owner', start, bill); return; }
  const { id: import_id } = add('imports', 'owner', start, { mill_id, name: 'Catatan lama.xlsx', counts: { debts: 1 } });
  add('debts', 'owner', start, { ...bill, import_id });
  if (!facts.devices) return;
  add('devices', 'owner', time(SCALE_DAYS, 8), { mill_id, kind: 'scale', name: 'Timbangan truk' });
  if (facts.devices > 1) book.sensor = add('devices', 'owner', time(SCALE_DAYS, 8.3), { mill_id, kind: 'dryer', name: 'Sensor pengering' }).id;
}
/** A load that was weighed since there is a scale: its number comes from there, but for a few that somebody typed. */
export const fromScale = ({ facts, hasStaff, newId, side }: Book, ago: number) =>
  (hasStaff && facts.devices && ago < SCALE_DAYS && !(facts.devices > 1 && side.maybe(0.12)) ? { reading_id: newId() } : {});
