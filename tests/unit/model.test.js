// Tests for the sums. Run with `npm test`. No database needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';

const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);
// 23 Dec 2026, 14:00 in Jakarta (07:00 UTC)
const NOW = Date.parse('2026-12-23T07:00:00Z');
const at = (day, hhmm = '09:00') => new Date(`${day}T${hhmm}:00+07:00`).toISOString();
const mill = { id: 'm1', name: 'Indramayu', capacity_t_day: 60, milling_cost_per_kg: 450, byproduct_per_kg: 320 };

test('profit per kg and break-even use the numbers from the design', () => {
  const idn = { paddy: 7650, yield: 62.4, sell: 12900, proc: 450, byp: 320 };
  close(M.margin(idn), 510.38);
  close(M.breakEven(idn), 7968.48);
  close(M.costPerKg(idn), 12709.62);
  const sbg = { paddy: 7900, yield: 60.1, sell: 12900, proc: 480, byp: 300 };
  assert.equal(Math.round(M.margin(sbg)), -425); // "Subang is losing Rp425 per kg"
  assert.equal(Math.round(M.breakEven(sbg)), 7645); // "break-even of Rp7,645"
  // at the break-even price the profit is zero
  close(M.margin({ ...sbg, paddy: M.breakEven(sbg) }), 0);
});

test('missing numbers give no answer instead of a wrong one', () => {
  assert.equal(M.margin({ paddy: 7000, yield: 0, sell: 12000 }), null);
  assert.equal(M.margin({ paddy: null, yield: 62, sell: 12000 }), null);
  assert.equal(M.breakEven({ yield: 62, sell: null }), null);
  assert.equal(M.avgPrice([]), null);
  assert.equal(M.verdict(null), null);
});

test('buy, wait or break-even', () => {
  assert.equal(M.verdict(510), 'buy');
  assert.equal(M.verdict(-425), 'wait');
  assert.equal(M.verdict(40), 'even');
  assert.equal(M.verdict(-60), 'even');
});

test('days are counted in Jakarta time', () => {
  assert.equal(M.dayKey('2026-12-22T17:30:00Z'), '2026-12-23'); // 00:30 in Jakarta
  assert.equal(M.dayKey('2026-12-22T16:59:00Z'), '2026-12-22');
  assert.equal(M.hourOf('2026-12-22T17:30:00Z'), 0);
  assert.equal(M.clock('2026-12-23T01:05:00Z'), '08.05');
  assert.equal(M.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(M.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(M.daysBetween('2026-12-23', '2027-01-15'), 23);
});

test('the fast Jakarta day matches the browser time-zone database', () => {
  const ref = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  for (let i = 0; i < 2000; i++) {
    const ts = Date.UTC(2024, 0, 1) + Math.floor(Math.random() * 4 * 365 * 86400000);
    assert.equal(M.dayKey(ts), ref(ts));
    assert.equal(M.dayKey(new Date(ts).toISOString()), ref(ts));
  }
});

test('weighted average price', () => {
  close(M.avgPrice([{ kg: 1000, price_per_kg: 7000 }, { kg: 3000, price_per_kg: 8000 }]), 7750);
});

const data = {
  mills: [mill],
  farmers: [{ id: 'f1', name: 'Pak Darto' }, { id: 'f2', name: 'Bu Sri', village: 'Lohbener' }],
  buyers: [{ id: 'b1', name: 'CV Beras Makmur' }],
  buys: [
    { id: 'p1', mill_id: 'm1', farmer_id: 'f1', net_kg: 8000, price_per_kg: 7600, created_at: at('2026-12-23', '08:10') },
    { id: 'p2', mill_id: 'm1', farmer_id: 'f2', net_kg: 2000, price_per_kg: 7850, created_at: at('2026-12-22', '10:00') },
    { id: 'p3', mill_id: 'm1', farmer_id: 'f2', net_kg: 5000, price_per_kg: 9999, created_at: at('2026-12-23', '11:00'), deleted_at: at('2026-12-23', '11:05') },
    { id: 'p4', mill_id: 'm1', farmer_id: 'f2', net_kg: 1000, price_per_kg: 7000, created_at: at('2026-10-01') }, // older than 30 days
  ],
  runs: [
    { id: 'r1', mill_id: 'm1', farmer_id: 'f1', paddy_kg: 5000, rice_kg: 3200, broken_kg: 200, bran_kg: 400, husk_kg: 1000, created_at: at('2026-12-23', '09:30'), head_rice_pct: 84 },
    { id: 'r2', mill_id: 'm1', farmer_id: 'f2', paddy_kg: 5000, rice_kg: 3000, broken_kg: 250, bran_kg: 400, husk_kg: 1050, created_at: at('2026-12-22', '13:00') },
  ],
  sales: [
    { id: 's1', mill_id: 'm1', buyer_id: 'b1', item: 'rice', kg: 2000, price_per_kg: 12900, created_at: at('2026-12-23', '13:20') },
    { id: 's2', mill_id: 'm1', buyer_id: 'b1', item: 'bran', kg: 300, price_per_kg: 3200, created_at: at('2026-12-23', '13:30') },
  ],
  stock: [
    { mill_id: 'm1', item: 'paddy', kg: 10000 },
    { mill_id: 'm1', item: 'rice', kg: 4200 },
  ],
  machines: [
    { id: 'k1', mill_id: 'm1', name: 'Pemecah kulit', service_every_days: 30, last_service_on: '2026-11-25' },
    { id: 'k2', mill_id: 'm1', name: 'Pemutih', service_every_days: 30, last_service_on: '2026-11-20' },
    { id: 'k3', mill_id: 'm1', name: 'Pengilap', service_every_days: 60, last_service_on: '2026-12-20' },
  ],
  gate: [
    { id: 'g1', mill_id: 'm1', plate: 'E 1', arrived_at: at('2026-12-23', '12:30'), created_at: at('2026-12-23', '12:30') },
    { id: 'g2', mill_id: 'm1', plate: 'E 2', arrived_at: at('2026-12-23', '13:40'), created_at: at('2026-12-23', '13:40') },
    { id: 'g3', mill_id: 'm1', plate: 'E 3', arrived_at: at('2026-12-23', '07:00'), created_at: at('2026-12-23', '07:00'), done_at: at('2026-12-23', '08:00') },
  ],
};

test('the terms behind the profit sums: 30-day prices and yield, ignoring hidden and old records', () => {
  const t = M.millTerms(data, mill, '2026-12-23');
  close(t.paddy, (8000 * 7600 + 2000 * 7850) / 10000); // 7650
  assert.equal(t.sell, 12900); // bran sales do not count as the rice price
  close(t.yield, 62);
  assert.equal(t.proc, 450);
  assert.equal(t.byp, 320);
});

test('a mill snapshot for today', () => {
  const s = M.millSnapshot(data, mill, NOW);
  assert.equal(s.riceKg, 3200);
  assert.equal(s.paddyInKg, 8000);
  close(s.yieldToday, 64);
  assert.equal(s.shippedKg, 2000);
  assert.equal(s.running, true);
  close(s.margin, 12900 + 320 - 7650 / 0.62 - 450);
  close(s.profitToday, 3200 * s.margin);
  assert.equal(s.farmersToday, 1);
  assert.equal(s.quality.id, 'r1');
  assert.equal(s.hours[8], 0);
  assert.equal(s.hours[9], 3200);
  assert.equal(s.hours[23], 3200);
});

test('a gate clerk gets the rice of today without the milling results: only the kilos', () => {
  const clerk = { ...data, buys: [], runs: [], sales: [], riceToday: [{ mill_id: 'm1', created_at: at('2026-12-23', '09:30'), rice_kg: 3200 }, { mill_id: 'm1', created_at: at('2026-12-22', '20:00'), rice_kg: 900 }, { mill_id: 'm2', created_at: at('2026-12-23', '09:30'), rice_kg: 50 }] };
  const s = M.millSnapshot(M.ofMill(clerk, 'm1'), mill, NOW);
  assert.deepEqual([s.riceKg, s.running, s.hours[8], s.hours[23]], [3200, true, 0, 3200]);
  assert.deepEqual([s.yieldToday, s.margin, s.quality, s.paddyMilledKg], [null, null, null, 0]);
});

test('stock adds records that are still waiting to be sent', () => {
  const d = { ...data, buys: [...data.buys, { id: 'x', mill_id: 'm1', net_kg: 500, _pending: true, created_at: at('2026-12-23', '13:00') }],
    sales: [...data.sales, { id: 'y', mill_id: 'm1', item: 'rice', kg: 200, _pending: true, created_at: at('2026-12-23', '13:00') }] };
  const s = M.millStock(d, 'm1');
  assert.equal(s.paddy, 10500);
  assert.equal(s.rice, 4000);
});

test('profit per day, for the calendar', () => {
  const w = M.profitDays(data, [mill], '2026-12-17', '2026-12-23');
  assert.equal(w.length, 7);
  assert.equal(w[6].day, '2026-12-23');
  assert.equal(w[0].day, '2026-12-17');
  assert.equal(w[0].value, 0);
  // Dec 22: prices up to Dec 22 have no rice sale yet, so the profit cannot be worked out
  assert.equal(w[5].value, null);
  close(w[6].value, M.dayProfit(data, mill, '2026-12-23'));
  assert.deepEqual(M.profitTotal(w), { rp: w[6].value, riceKg: w[6].riceKg, days: 1, good: Number(w[6].value >= 0), bad: Number(w[6].value < 0) }, 'a day without prices does not count');
});

test('paddy price per day', () => {
  const p = M.paddyPriceDays(data, ['m1'], NOW, 30);
  assert.equal(p.length, 30);
  assert.equal(p[29].price, 7600);
  assert.equal(p[28].price, 7850);
  assert.equal(p[0].price, null);
});

test('farmer ranking by milling yield', () => {
  const r = M.farmerRanking(data, ['m1'], NOW);
  assert.deepEqual(r.map((x) => x.name), ['Pak Darto', 'Bu Sri']);
  close(r[0].yield, 64);
  close(r[1].yield, 60);
});

test('trucks waiting at the gate, longest first', () => {
  const q = M.gateQueue(data, ['m1'], NOW);
  assert.deepEqual(q.map((v) => v.plate), ['E 1', 'E 2']);
  assert.equal(q[0].waitMin, 90);
});

test('machine service is due by days since the last service', () => {
  const s = M.millSnapshot(data, mill, NOW).machines;
  assert.equal(s[0].since, 28); assert.equal(s[0].state, 'soon');
  assert.equal(s[1].since, 33); assert.equal(s[1].state, 'due');
  assert.equal(s[2].state, 'ok');
});

test('tax for the month is due on the 15th and reported on the 20th of the next month', () => {
  const t = M.taxMonth({ pph25_monthly: 18400000, pph21_monthly: 6200000, pph23_monthly: 1100000 }, NOW);
  assert.equal(t.total, 25700000);
  assert.equal(t.payBy, '2027-01-15');
  assert.equal(t.reportBy, '2027-01-20');
  assert.equal(t.daysLeft, 23);
  assert.equal(t.items.find((i) => i.key === 'ppn').rp, 0);
  assert.equal(t.month, 12);
  // on 10 June the payment coming is May's, due 15 June
  const j = M.taxMonth(null, Date.parse('2026-06-10T03:00:00Z'));
  assert.deepEqual([j.month, j.payBy, j.daysLeft], [5, '2026-06-15', 5]);
  const jan = M.taxMonth(null, Date.parse('2027-01-05T03:00:00Z'));
  assert.deepEqual([jan.month, jan.year, jan.payBy], [12, 2026, '2027-01-15']);
});

test('alerts: worst first', () => {
  const snaps = [M.millSnapshot(data, mill, NOW)];
  const a = M.alerts(data, snaps, M.taxMonth({}, NOW), NOW);
  assert.deepEqual(a.map((x) => x.kind), ['service', 'serviceSoon', 'truckWait']);
  // a losing mill raises a loss alert
  const losing = { ...data, buys: [{ id: 'q', mill_id: 'm1', farmer_id: 'f1', net_kg: 1000, price_per_kg: 9500, created_at: at('2026-12-23', '08:00') }] };
  const a2 = M.alerts(losing, [M.millSnapshot(losing, mill, NOW)], null, NOW);
  assert.equal(a2[0].kind, 'loss');
  // tax due within five days
  const a3 = M.alerts(data, [], M.taxMonth({ pph25_monthly: 1 }, Date.parse('2027-01-12T03:00:00Z')), NOW);
  assert.equal(a3[0].kind, 'tax');
});

test('timeline of today', () => {
  const tl = M.timeline(data, [mill], NOW);
  assert.deepEqual(tl.map((e) => e.kind), ['truck', 'buy', 'mill', 'truck', 'sell', 'sell', 'truck']);
});

test('roles decide what each person can do', () => {
  const mem = [
    { org_id: 'o', email: 'a@x', mill_id: null, role: 'owner' },
    { org_id: 'o', email: 'c@x', mill_id: 'm1', role: 'clerk' },
  ];
  assert.ok(M.can(M.rolesFor(mem, 'a@x', 'o', 'm1'), 'money'));
  const clerk = M.rolesFor(mem, 'c@x', 'o', 'm1');
  assert.ok(M.can(clerk, 'buy'));
  assert.ok(!M.can(clerk, 'money'));
  assert.ok(!M.can(clerk, 'sell'));
  assert.deepEqual(M.rolesFor(mem, 'c@x', 'o', 'm2'), []);
});
