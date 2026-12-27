// Payments in parts, names that are nearly the same, corrected records, and looking back by month.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';
import { receiptText } from '../../src/lib/receipt.ts';
import '../../scripts/ts-hooks.js';

const { lastPrice, withPrice } = await import('../../src/lib/flow.ts');
const { changeLine } = await import('../../src/lib/changes.ts');

const at = (day, hhmm = '09:00') => new Date(`${day}T${hhmm}:00+07:00`).toISOString();
const buy = { id: 'b1', mill_id: 'm1', farmer_id: 'f1', gross_kg: 1000, net_kg: 1000, price_per_kg: 7000, total_rp: 7000000, advance_rp: 1000000, created_at: at('2026-12-20') };
const part = (id, amount_rp, how, day) => ({ id, mill_id: 'm1', purchase_id: 'b1', amount_rp, how, created_at: at(day) });

test('everything that was paid of a purchase: the parts and the rest, oldest first', () => {
  const data = { payments: [part('p2', 1500000, 'cash', '2026-12-22'), part('p1', 2000000, 'transfer', '2026-12-21')] };
  assert.deepEqual(M.paymentsOf(data, buy).map((p) => [p.amount, p.how, p.part?.id]), [[2000000, 'transfer', 'p1'], [1500000, 'cash', 'p2']]);
  const paid = { ...buy, paid: true, paid_how: 'transfer', paid_at: at('2026-12-23') };
  const all = M.paymentsOf(data, paid);
  assert.deepEqual([all[2].amount, all[2].how, all[2].part], [2500000, 'transfer', undefined], 'the last one is what was left');
  assert.equal(all.reduce((a, p) => a + p.amount, 0), 6000000, 'together: the total without what was kept for the advance');
  assert.deepEqual(M.paymentsOf({ payments: [] }, buy), []);
});

test('the receipt has a line for every payment, and what is still open', () => {
  const f = { rp: (v) => 'Rp' + v, kgs: (v) => v + ' kg', pct: (v) => v + '%', date: (ts) => ts.slice(8, 10) + ' Des', clock: () => '09.00' };
  const context = { company: 'PB', mill: 'H', who: 'Pak A', lang: 'id', advanceLeft: 0, f };
  const first = { amount: 2000000, how: 'transfer', at: at('2026-12-21') };
  const open = receiptText('buy', { ...buy, moisture_pct: 20 }, { ...context, payments: [first] });
  assert.match(open, /Dibayar 21 Des: Rp2000000, transfer\n\*Sisa: Rp4000000\*/);
  const done = receiptText('buy', { ...buy, moisture_pct: 20, paid: true }, { ...context, payments: [first, { amount: 4000000, how: 'cash', at: at('2026-12-22') }] });
  assert.match(done, /Dibayar 21 Des: Rp2000000, transfer\nDibayar 22 Des: Rp4000000, tunai\nStatus: Lunas/);
  const once = receiptText('buy', { ...buy, moisture_pct: 20, paid: true }, { ...context, payments: [{ amount: 6000000, how: 'cash', at: at('2026-12-20') }] });
  assert.match(once, /Status: Lunas, tunai/);
  assert.doesNotMatch(once, /Dibayar 20/);
});

test('what should be in the cash box: only cash, only since the last count, only this mill', () => {
  const cash = [{ id: 'c1', mill_id: 'm1', counted_rp: 9000000, created_at: at('2026-12-20', '17:00') }];
  const paid = (id, how, time, more) => ({ ...buy, id, advance_rp: 0, total_rp: 1000000, paid: true, paid_how: how, paid_at: time, ...more });
  const data = {
    cash, payments: [part('p1', 2000000, 'cash', '2026-12-21'), part('p2', 500000, 'transfer', '2026-12-21')],
    buys: [buy, paid('b2', 'cash', at('2026-12-21')), paid('b3', 'transfer', at('2026-12-21')), paid('b4', 'cash', at('2026-12-19')), paid('b5', 'cash', at('2026-12-21'), { mill_id: 'm2' }), paid('b6', 'cash', at('2026-12-21'), { deleted_at: at('2026-12-21') })],
    sales: [{ id: 's1', mill_id: 'm1', kg: 10, price_per_kg: 300000, total_rp: 3000000, paid: true, paid_how: 'cash', paid_at: at('2026-12-22'), created_at: at('2026-12-01') }],
    expenses: [{ id: 'e1', mill_id: 'm1', amount_rp: 400000, how: 'cash', approved_at: at('2026-12-21') }, { id: 'e2', mill_id: 'm1', amount_rp: 900000, how: 'cash', approved_at: null }],
    advances: [{ id: 'a1', mill_id: 'm1', kind: 'give', amount_rp: 100000, how: 'cash', approved_at: at('2026-12-21') }, { id: 'a2', mill_id: 'm1', kind: 'repay', amount_rp: 50000, how: 'cash', approved_at: at('2026-12-21') }],
  };
  const now = M.cashSince(data, 'm1', at('2026-12-23'));
  assert.deepEqual(now.parts, { opening: 9000000, sales: 3000000, repaid: 50000, paddy: 3000000, expenses: 400000, advances: 100000 });
  assert.equal(now.expected, 8550000);
  assert.equal(M.cashSince(data, 'm2', at('2026-12-23')), null, 'never counted there');
});

test('a farmer is found by a part of the name, and by a name that is nearly right', () => {
  const people = ['Bu Narti', 'Pak Rahmat', 'H. Sulaeman', 'Pak Darto', 'Bu Kartini'].map((name, i) => ({ id: String(i), name }));
  const names = (typed) => M.findPeople(people, typed).map((x) => [x.person.name, x.near]);
  assert.deepEqual(names('narti'), [['Bu Narti', false]]);
  assert.deepEqual(names('Pak Rahmad'), [['Pak Rahmat', true]]);
  assert.deepEqual(names('Haji Sulaiman'), [['H. Sulaeman', true]]);
  assert.deepEqual(names('Pak Budi'), []);
  assert.deepEqual(names('  '), []);
  assert.equal(names('pak').length, 2, 'the word in front still finds them');
  assert.equal(M.sameName(people, ' bu  narti ')?.id, '0');
  assert.equal(M.sameName(people, 'narti'), undefined);
});

test('a corrected record is not a deleted one, and neither is one that was brought back', () => {
  const change = (row_id, more = {}) => ({ id: 1, table_name: 'paddy_purchases', action: 'UPDATE', row_id, changed: ['deleted_at'], fields: { deleted_at: at('2026-12-20') }, ...more });
  const data = { buys: [{ id: 'new', replaces: 'old' }], runs: [], sales: [], expenses: [] };
  assert.equal(M.fixOf(data, change('old')).id, 'new');
  assert.equal(M.isDelete(data, change('old')), false);
  assert.equal(M.isDelete(data, change('gone')), true);
  assert.equal(M.isDelete(data, change('far', { fix: { gross_kg: 5 } })), false, 'the server says so for records that are not on this phone');
  assert.equal(M.isDelete(data, change('back', { fields: { deleted_at: null } })), false);
  assert.equal(M.isDelete(data, change('gone', { changed: ['paid'] })), false);
});

test('who changed what: a yes that takes a no away reads as a yes, and a no that takes a yes away as a no', () => {
  const words = {
    logThing: { paddy_purchases: 'pembelian gabah' }, hows: { cash: 'Tunai' },
    logVerb: { pay_ok_at: 'mengizinkan bayar', pay_no_why: 'melarang bayar', other: 'mengubah' }, logBack: { pay_ok_at: 'membatalkan izin bayar', pay_no_why: 'mencabut larangan bayar' },
  };
  const app = { V: { who: () => 'Pak Hadi', farmerName: () => 'Pak Foto' }, data: {}, t: (key) => words[key], f: { kilos: (v) => `${v} kg`, rp: (v) => `Rp${v}` } };
  const line = (changed, fields) => changeLine(app, { action: 'UPDATE', table_name: 'paddy_purchases', row_id: 'b1', user_id: 'u1', changed, fields: { farmer_id: 'f1', ...fields } }).text;
  assert.equal(line(['pay_no_why', 'pay_ok_at'], { pay_ok_at: at('2026-12-20'), pay_no_why: null }), 'mengizinkan bayar pembelian gabah Pak Foto');
  assert.equal(line(['pay_no_why', 'pay_ok_at'], { pay_ok_at: null, pay_no_why: 'Timbang ulang' }), 'melarang bayar pembelian gabah Pak Foto');
  assert.equal(line(['pay_no_why'], { pay_ok_at: null, pay_no_why: null }), 'mencabut larangan bayar pembelian gabah Pak Foto');
  assert.equal(line(['pay_ok_at'], { pay_ok_at: null, pay_no_why: null }), 'membatalkan izin bayar pembelian gabah Pak Foto');
});

test('months: first and last day, and the ones before this one', () => {
  assert.deepEqual(M.monthDays('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(M.monthDays('2026-12'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(M.monthsBack('2026-02-28', 4), ['2026-02', '2026-01', '2025-12', '2025-11']);
});

test('the owner\'s no stops everyone, also the owner; the limit only stops the others', () => {
  const big = { total_rp: 50, paid: false }, no = { ...big, pay_no_why: 'timbang ulang' };
  assert.deepEqual([M.needsPayOk(big, 40), M.needsPayOk(big, 40, true), M.needsPayOk(no, 40, true), M.needsPayOk(no, null, true)], [true, false, true, true]);
  const rows = [{ id: 'a', mill_id: 'm1', created_at: '1', ...big }, { id: 'b', mill_id: 'm1', created_at: '2', ...no }];
  const ok = M.approvals({ owedBuys: rows, buys: rows, advances: [], expenses: [] }, ['m1'], 40);
  assert.deepEqual([ok.pay.map((r) => r.id), ok.no.map((r) => r.id), ok.count], [['a'], ['b'], 1]);
});

test('the price that is filled in is the last one of the same thing, for the same buyer first, and never made up', () => {
  const sale = (id, item, buyer_id, price_per_kg, created_at, more) => ({ id, mill_id: 'm1', item, buyer_id, price_per_kg, created_at, ...more });
  const app = { data: { buys: [], sales: [sale('1', 'rice', 'b1', 13000, '1'), sale('2', 'bran', 'b1', 3200, '2'), sale('3', 'bran', 'b2', 3500, '3'), sale('4', 'bran', 'b2', 9999, '4', { deleted_at: '5' })] } };
  const flow = (more) => ({ kind: 'sell', mill: 'm1', item: 'rice', who: null, fix: null, price: '', suggested: ['price'], ...more });
  assert.equal(lastPrice(app, flow()), 13000);
  assert.equal(lastPrice(app, flow({ item: 'bran' })), 3500);
  assert.equal(lastPrice(app, flow({ item: 'bran', who: 'b1' })), 3200);
  assert.equal(withPrice(app, flow({ item: 'husk', price: '13000' })).price, '', 'husk was never sold: no price of rice for it');
  assert.equal(withPrice(app, flow({ kind: 'buy' })).price, '');
  assert.equal(withPrice(app, flow({ item: 'bran', price: '4000', suggested: [] })).price, '4000', 'what someone typed stays');
});

test('searching the records also finds what was sold', () => {
  const rows = [{ id: '1', who: 'Toko A', item: 'bran', kg: 5 }, { id: '2', who: 'Toko Dedak', item: 'rice', kg: 5 }, { id: '3', who: 'Toko C', item: 'rice', kg: 5 }];
  assert.deepEqual(M.searchRows(rows, 'dedak', { bran: 'Dedak', rice: 'Beras' }).map((r) => r.id), ['1', '2']);
});
