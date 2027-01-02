// The sums of jasa giling, quality sheets, the dryer, harvests, buyers on credit and the report for a bank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';

const NOW = Date.parse('2027-01-03T07:00:00Z'); // a Sunday, 14:00 in Jakarta
const at = (day, hhmm = '09:00') => new Date(`${day}T${hhmm}:00+07:00`).toISOString();
const data = (more = {}) => ({ mills: [], farmers: [], buyers: [], runs: [], sales: [], buys: [], sold: [], adjustments: [], advances: [], expenses: [], cash: [], permits: [], ...more });
const close = (a, b, eps = 0.05) => assert.ok(Math.abs(a - b) <= eps, `${a} is not close to ${b}`);

test('jasa giling: the fee per kilo of paddy, per kilo of rice, or a part of the rice', () => {
  const run = { paddy_kg: 1000, rice_kg: 560 }, terms = (fee_how, more) => ({ fee_how, fee_rp: null, fee_pct: null, rice_pct: null, extras: 'mill', ...more });
  assert.deepEqual(M.tollResult(run, terms('paddy', { fee_rp: 500 })), { dueKg: 560, keptKg: 0, feeRp: 500000 });
  assert.deepEqual(M.tollResult(run, terms('rice', { fee_rp: '900.00' })), { dueKg: 560, keptKg: 0, feeRp: 504000 });
  assert.deepEqual(M.tollResult(run, terms('share', { fee_pct: 10 })), { dueKg: 504, keptKg: 56, feeRp: 0 });
  // A promised yield, as Bulog asks: what is above it stays, what is below it the mill has to add.
  assert.deepEqual(M.tollResult(run, terms('paddy', { fee_rp: 600, rice_pct: 53 })), { dueKg: 530, keptKg: 30, feeRp: 600000 });
  assert.deepEqual(M.tollResult({ paddy_kg: 1000, rice_kg: 510 }, terms('paddy', { fee_rp: 600, rice_pct: 53 })), { dueKg: 530, keptKg: -20, feeRp: 600000 });
  assert.equal(M.tollResult(run, undefined), null, 'nothing agreed: nothing is made up');
});

test('a lot says what has to happen next, until everything went back and the fee is paid', () => {
  const lot = { id: 'l1', mill_id: 'm1', owner_id: 'o1', terms_id: 't1', paddy_kg: 1000, created_at: at('2026-12-30') }, mill_id = 'm1', lot_id = 'l1';
  const terms = { id: 't1', owner_id: 'o1', mill_id, fee_how: 'paddy', fee_rp: 500, fee_pct: null, rice_pct: null, extras: 'owner', created_at: at('2026-12-01') };
  const row = (more) => M.lotRows(data({ tollOwners: [{ id: 'o1', mill_id, name: 'Pak Oman' }], tollTerms: [terms], tollLots: [lot], ...more }), NOW)[0];
  assert.deepEqual([row({ tollTerms: [{ ...terms, id: 'x' }] }).state, row({}).state, row({}).left.paddy, row({}).days], ['terms', 'mill', 1000, 4]);
  // 800 kg wet out of the dryer as 700, 600 of it milled.
  const drying = [{ id: 'd1', mill_id, lot_id, wet_kg: 800, dry_kg: 700, created_at: at('2026-12-31'), done_at: at('2026-12-31', '18:00') }], run = { id: 'r1', mill_id, lot_id, paddy_kg: 900, rice_kg: 500, broken_kg: 20, bran_kg: 90, husk_kg: 180, created_at: at('2027-01-01') };
  assert.deepEqual([row({ drying, tollRuns: [{ ...run, paddy_kg: 600 }] }).state, row({ drying, tollRuns: [{ ...run, paddy_kg: 600 }] }).left.paddy], ['mill', 300]);
  const milled = row({ drying, tollRuns: [run] });
  assert.deepEqual([milled.state, milled.left, milled.feeRp], ['hand', { paddy: 0, rice: 500, broken: 20, bran: 90, husk: 180 }, 450000]);
  const out = (item, kg, more) => ({ id: item, mill_id, lot_id, item, kg, created_at: at('2027-01-02'), ...more }), all = [out('rice', 500), out('broken', 20), out('bran', 90), out('husk', 180)];
  assert.equal(row({ drying, tollRuns: [run], tollOuts: [...all.slice(1), out('rice', 500, { deleted_at: at('2027-01-02') })] }).state, 'hand', 'a hidden hand-over never happened');
  assert.deepEqual([row({ drying, tollRuns: [run], tollOuts: all }).state, row({ drying, tollRuns: [run], tollOuts: all, tollFees: [{ id: 'f', mill_id, lot_id, amount_rp: 450000, created_at: at('2027-01-02') }] }).state], ['pay', 'done']);
  // Without the terms (the operator does not see them) nothing about money or kilos to give back is guessed.
  const operator = row({ tollTerms: [], drying, tollRuns: [run] });
  assert.deepEqual([operator.feeRp, operator.left.rice, operator.state], [0, 0, 'hand']);
});

test('a batch fits a class only when every number that was measured fits, and nothing is said about the rest', () => {
  const best = { water_pct: 13.5, broken_pct: 12, menir_pct: 0.4, polish_pct: 96, other_pct: 0.5, paddy_grains: 0, dirt_pct: 0 };
  const grade = (more) => M.gradeOf({ ...best, ...more });
  assert.deepEqual([grade().grade, grade({ broken_pct: 15 }).grade, grade({ broken_pct: 15.1 }).grade, grade({ broken_pct: 25.1 }).grade, grade({ water_pct: 14.1 }).grade, grade({ polish_pct: 94.9 }).grade], ['premium', 'premium', 'medium', null, null, null]);
  assert.deepEqual(grade({ menir_pct: '1.20' }).tooMuch, ['menir_pct']);
  const few = M.gradeOf({ water_pct: 13, broken_pct: 10 });
  assert.deepEqual([few.grade, few.missing], ['premium', ['menir_pct', 'polish_pct', 'other_pct', 'paddy_grains', 'dirt_pct']]);
});

test('the dryer: water that left, paddy that is missing besides it, and how long it still takes', () => {
  close(M.dryWeight(5000, 24, 14), 4418.6);
  const load = (more) => ({ id: 'd', mill_id: 'm1', lot_id: null, how: 'machine', wet_kg: 5000, wet_pct: 24, dry_kg: 4400, dry_pct: 14, fuel: 'diesel', fuel_amount: 35, created_at: at('2027-01-02', '20:00'), done_at: at('2027-01-03', '06:00'), ...more });
  const [fine] = M.dryRows(data({ drying: [load()] }), NOW), [lost] = M.dryRows(data({ drying: [load({ dry_kg: 4200 })] }), NOW), [busy] = M.dryRows(data({ drying: [load({ done_at: null, dry_kg: null, dry_pct: null })] }), NOW);
  assert.deepEqual([fine.hours, fine.perHour, fine.fuelPerTon, fine.lossy, lost.lossy], [10, 1, 7, false, true]);
  close(fine.waterKg, 581.4); close(lost.lostKg, 218.6); close(lost.lostPct, 4.95);
  assert.deepEqual([busy.hours, busy.lostKg, busy.perHour], [18, 0, null]);
  const readings = (from, perHour, temp_c = 41) => Array.from({ length: 13 }, (_, i) => ({ at: new Date(NOW - (12 - i) * 600000).toISOString(), water_pct: from - (perHour * i) / 6, temp_c }));
  const dries = M.forecast(readings(20, 1));
  close(dries.water, 18); close(dries.hours, 4); assert.deepEqual([dries.hot, dries.dry], [false, false]);
  assert.deepEqual([M.forecast(readings(20, 0)).hours, M.forecast(readings(15, 1)).dry, M.forecast(readings(15, 1, 44)).hot, M.forecast([]).water], [null, true, true, null]);
});

test('harvests: who to call, and how much paddy comes in which week', () => {
  const field = (id, harvest_on, more) => ({ id, mill_id: 'm1', farmer_id: 'f1', harvest_on, expected_kg: 10000, created_at: at('2026-12-01'), ...more });
  const rows = M.plantingRows(data({ farmers: [{ id: 'f1', name: 'Pak Asep', phone: '0812' }], plantings: [field('far', '2027-01-25'), field('near', '2027-01-10'), field('called', '2027-01-08', { called_at: at('2027-01-02') }), field('over', '2026-12-30'), field('closed', '2027-01-09', { closed_at: at('2027-01-02') })] }), NOW);
  assert.deepEqual(rows.map((r) => [r.id, r.days, r.call]), [['over', -4, true], ['called', 5, false], ['near', 7, true], ['far', 22, false]]);
  const weeks = M.harvestWeeks(rows, NOW);
  assert.deepEqual([weeks.length, weeks[0].from, weeks[0].to, weeks.map((w) => w.kg / 1000).slice(0, 5)], [12, '2026-12-28', '2027-01-03', [10, 20, 0, 0, 10]]);
});

test('buyers: a bill is late after its day, and old bills count too', () => {
  const sale = (id, more) => ({ id, mill_id: 'm1', buyer_id: 'b1', item: 'rice', kg: 1000, price_per_kg: 13000, total_rp: 13000000, paid: false, created_at: at('2026-12-20'), ...more });
  const all = data({ buyers: [{ id: 'b1', mill_id: 'm1', name: 'Agen', limit_rp: 20000000, pay_days: 7, reminded_at: at('2027-01-01') }, { id: 'b2', mill_id: 'm1', name: 'Warung' }],
    owedSales: [sale('s1', { due_on: '2026-12-27' }), sale('s2', { due_on: '2027-01-03', created_at: at('2026-12-27') }), sale('s3', { paid: true }), sale('s4', { buyer_id: 'b2', due_on: null })], debts: [{ id: 'd1', mill_id: 'm1', buyer_id: 'b1', amount_rp: 2000000, since_on: '2026-11-01', due_on: null, paid: false, created_at: at('2026-12-01') }] });
  const [agent, shop] = M.buyerRows(all, ['m1'], NOW);
  assert.deepEqual([agent.owes, agent.lateRp, agent.lateDays, agent.over, agent.room, agent.remindedDays, agent.bills.length], [28000000, 13000000, 7, true, 0, 2, 3]);
  assert.deepEqual([shop.owes, shop.lateRp, shop.over, shop.room], [13000000, 0, false, null], 'no day was agreed: old, but not late');
  assert.deepEqual(M.buyerRows(all, ['m2'], NOW).map((b) => b.owes), [0, 0]);
});
