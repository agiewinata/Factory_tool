// Expenses, farmer advances (kasbon), buyer orders, the daily report and printer bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';
import { reportText, escposBytes } from '../../src/lib/report.ts';
import { receiptText } from '../../src/lib/receipt.ts';

const NOW = Date.parse('2026-12-24T05:00:00Z'); // 12.00 in Jakarta
const at = (day, h = 9) => new Date(Date.parse(day + 'T00:00:00Z') + (h - 7) * 3600000).toISOString();
const mill = { id: 'm1', name: 'Haurgeulis', capacity_t_day: 50, milling_cost_per_kg: 450, byproduct_per_kg: 300 };
const base = () => ({
  mills: [mill],
  buys: [{ id: 'b1', mill_id: 'm1', farmer_id: 'f1', net_kg: 10000, total_rp: 70000000, price_per_kg: 7000, created_at: at('2026-12-20') }],
  runs: [{ id: 'r1', mill_id: 'm1', paddy_kg: 10000, rice_kg: 6000, created_at: at('2026-12-21') },
    { id: 'r2', mill_id: 'm1', paddy_kg: 1000, rice_kg: 600, created_at: at('2026-12-24') }],
  sales: [{ id: 's1', mill_id: 'm1', buyer_id: 'y1', item: 'rice', kg: 5000, price_per_kg: 13000, created_at: at('2026-12-22') }],
  stock: [], machines: [], gate: [],
});

test('without expenses the milling cost per kg is the one typed in settings', () => {
  const t = M.millTerms(base(), mill, '2026-12-24');
  assert.equal(t.proc, 450);
  assert.equal(t.procReal, false);
});

test('one diesel receipt is not the whole milling cost: until expenses are recorded every week, the typed one stays', () => {
  const spent = (...days) => ({ ...base(), expenses: days.map((spent_on, i) => ({ id: `e${i}`, mill_id: 'm1', kind: 'diesel', amount_rp: 700000, spent_on })) });
  const cost = (d, day = '2026-12-24') => { const { proc, procReal } = M.millTerms(d, mill, day); return [proc, procReal]; };
  assert.deepEqual(cost(spent('2026-12-24')), [450, false]);
  assert.deepEqual(cost(spent('2026-11-26')), [450, false], 'also not when that one receipt is four weeks old');
  assert.deepEqual(cost(spent('2026-12-24', '2026-12-15', '2026-12-08')), [450, false], 'three weeks');
  assert.deepEqual(cost(spent('2026-12-24', '2026-12-15', '2026-12-08', '2026-12-01')), [2800000 / 6600, true], 'four weeks in a row');
});

test('with expenses in every week the milling cost per kg is the real one, and profit follows it', () => {
  const d = { ...base(), expenses: [
    { id: 'e1', mill_id: 'm1', kind: 'diesel', amount_rp: 1500000, spent_on: '2026-12-21' },
    { id: 'e5', mill_id: 'm1', kind: 'diesel', amount_rp: 200000, spent_on: '2026-12-14' },
    { id: 'e6', mill_id: 'm1', kind: 'diesel', amount_rp: 200000, spent_on: '2026-12-07' },
    { id: 'e7', mill_id: 'm1', kind: 'diesel', amount_rp: 100000, spent_on: '2026-11-30' },
    { id: 'e2', mill_id: 'm1', kind: 'wages', amount_rp: 1300000, spent_on: '2026-12-23' },
    { id: 'e3', mill_id: 'm1', kind: 'repair', amount_rp: 999999, spent_on: '2026-12-23', deleted_at: '2026-12-23T10:00:00Z' },
    { id: 'e4', mill_id: 'm1', kind: 'other', amount_rp: 5000000, spent_on: '2026-10-01' }, // too old
  ] };
  const t = M.millTerms(d, mill, '2026-12-24');
  assert.equal(t.procReal, true);
  assert.equal(t.proc, 3300000 / 6600); // Rp500 per kg of rice
  const s = M.expenseSummary(d, ['m1'], '2026-12-24');
  assert.equal(s.total, 3300000);
  assert.equal(s.byKind.diesel, 2000000);
  assert.equal(s.byKind.wages, 1300000);
  assert.equal(s.rows.length, 5);
  assert.equal(s.perKg, 500);
  assert.equal(s.rows[0].id, 'e2', 'newest first');
  // profit per kg goes down by the difference between the real cost and the typed one
  const g0 = M.margin(M.millTerms(base(), mill, '2026-12-24'));
  assert.equal(Math.round(g0 - M.margin(t)), 50);
});

test('advances: what each farmer still owes, with what is still on the phone', () => {
  const d = {
    advBal: [{ farmer_id: 'f1', left_rp: 300000, last_given_on: '2026-12-01' }, { farmer_id: 'f2', left_rp: 0 }],
    advances: [{ id: 'a9', farmer_id: 'f1', kind: 'give', amount_rp: 100000, given_on: '2026-12-24', _pending: true },
      { id: 'a10', farmer_id: 'f3', kind: 'give', amount_rp: 50000, _pending: true }],
    buys: [{ id: 'p1', farmer_id: 'f1', advance_rp: 150000, _pending: true }, { id: 'p2', farmer_id: 'f1', advance_rp: 999, created_at: at('2026-12-24') }],
  };
  const m = M.advanceLeft(d);
  assert.equal(m.get('f1').left, 250000); // server 300k + 100k waiting - 150k taken off a waiting purchase (p2 is already in the server sum)
  assert.equal(m.get('f1').lastGiven, '2026-12-24');
  assert.equal(m.get('f2').left, 0);
  assert.equal(m.get('f3').left, 50000);
});

test('money owed to a farmer leaves out what was kept back for their advance', () => {
  const d = { owedBuys: [
    { id: 'p1', mill_id: 'm1', farmer_id: 'f1', total_rp: 7000000, advance_rp: 2000000, net_kg: 1000, price_per_kg: 7000, created_at: at('2026-12-23') },
    { id: 'p2', mill_id: 'm1', farmer_id: 'f2', total_rp: 500000, advance_rp: 500000, net_kg: 100, price_per_kg: 5000, created_at: at('2026-12-23') },
  ], owedSales: [] };
  const o = M.owed(d, ['m1'], NOW);
  assert.equal(o.farmers.total, 5000000);
  assert.equal(o.farmers.rows.length, 1, 'a purchase fully paid by the advance is not owed');
  assert.equal(o.farmers.rows[0].payable, 5000000);
});

test('orders: delivered, left, late, and done ones last', () => {
  const d = {
    orders: [
      { id: 'o1', mill_id: 'm1', buyer_id: 'y1', item: 'rice', kg: 5000, due_on: '2026-12-23', created_at: at('2026-12-10') },
      { id: 'o2', mill_id: 'm1', buyer_id: 'y2', item: 'rice', kg: 1000, due_on: '2026-12-30', created_at: at('2026-12-11') },
      { id: 'o3', mill_id: 'm1', buyer_id: 'y1', item: 'bran', kg: 800, created_at: at('2026-12-12') },
      { id: 'o4', mill_id: 'm1', buyer_id: 'y1', item: 'rice', kg: 100, closed_at: '2026-12-20T00:00:00Z', created_at: at('2026-12-01') },
    ],
    orderStatus: [{ order_id: 'o1', delivered_kg: 3000 }, { order_id: 'o3', delivered_kg: 800 }],
    sales: [{ id: 'x', mill_id: 'm1', order_id: 'o1', kg: 500, _pending: true }],
  };
  const r = M.orderRows(d, ['m1'], NOW);
  assert.deepEqual(r.map((o) => o.id), ['o1', 'o2', 'o3', 'o4']);
  assert.equal(r[0].deliveredKg, 3500);
  assert.equal(r[0].leftKg, 1500);
  assert.equal(r[0].daysLeft, -1);
  assert.equal(r[2].done, true, 'fully delivered');
  assert.equal(r[3].done, true, 'closed by hand');
  const al = M.alerts(d, [{ id: 'm1', name: 'H', machines: [], stock: { paddy: 0, rice: 0 }, margin: null }], null, NOW);
  assert.deepEqual(al.map((a) => [a.kind, a.level, a.go]), [['orderDue', 'bad', 'orders']], 'and it opens the page with the orders');
});

test('the daily report adds up today and reads well in both languages', () => {
  const d = { ...base(), expenses: [{ id: 'e1', mill_id: 'm1', kind: 'diesel', amount_rp: 350000, spent_on: '2026-12-24' }],
    buys: [...base().buys, { id: 'b2', mill_id: 'm1', farmer_id: 'f1', net_kg: 2000, price_per_kg: 7100, total_rp: 14200000, created_at: at('2026-12-24', 10) }],
    owedBuys: [], owedSales: [] };
  const r = M.dayReport(d, [mill], NOW);
  assert.equal(r.day, '2026-12-24');
  assert.equal(r.per[0].paddyKg, 2000);
  assert.equal(r.per[0].riceKg, 600);
  assert.equal(r.per[0].costRp, 350000);
  const f = { rp: (v) => 'Rp' + Math.round(v).toLocaleString('id-ID'), kgs: (v) => v + ' kg', pct: (v) => v.toFixed(1) + '%', date: (x) => x };
  const id = reportText(r, { company: 'PB Tes', lang: 'id', money: true, f });
  assert.match(id, /\*Laporan harian PB Tes\*/);
  assert.match(id, /Gabah masuk: 2000 kg \(Rp14\.200\.000\)/);
  assert.match(id, /Pengeluaran: Rp350\.000/);
  assert.match(id, /Perkiraan untung: /);
  const clerk = reportText(r, { company: 'PB Tes', lang: 'en', money: false, f });
  assert.doesNotMatch(clerk, /Rp/, 'no money for people who may not see it');
  assert.match(clerk, /Rice out: 600 kg/);
});

test('a receipt with an advance shows what was kept back and what is paid', () => {
  const f = { rp: (v) => 'Rp' + v, kgs: (v) => v + ' kg', pct: (v) => v + '%', date: () => '24 Des', clock: () => '09.00' };
  const t = receiptText('buy', { id: 'abc', gross_kg: 1000, deduction_kg: 0, moisture_pct: 20, price_per_kg: 7000, advance_rp: 2000000, created_at: at('2026-12-24') },
    { company: 'PB', mill: 'H', who: 'Pak A', lang: 'id', advanceLeft: 500000, f });
  assert.match(t, /Total: Rp7000000\n/);
  assert.match(t, /Potong kasbon: Rp2000000/);
  assert.match(t, /\*Dibayar: Rp5000000\*/);
  assert.match(t, /Sisa kasbon: Rp500000/);
});

test('printer bytes: plain letters, bold lines, wrapped at 32, and a cut at the end', () => {
  const b = escposBytes('*Nota pembelian*\nPB Tes · Haurgeulis\nTotal: Rp\u00a07.000\n' + 'x'.repeat(40));
  const txt = Buffer.from(b).toString('latin1');
  assert.deepEqual([...b.slice(0, 2)], [0x1b, 0x40]);
  assert.ok(txt.includes('\x1bE\x01Nota pembelian\n\x1bE\x00'), 'bold title');
  assert.ok(txt.includes('PB Tes - Haurgeulis\n'));
  assert.ok(txt.includes('Total: Rp 7.000\n'));
  assert.ok(txt.includes('x'.repeat(32) + '\n' + 'x'.repeat(8) + '\n'), 'long line wrapped');
  assert.ok([...b].every((c) => c < 0x80), 'only plain bytes');
  assert.deepEqual([...b.slice(-4)], [0x1d, 0x56, 0x42, 0x00]);
});
