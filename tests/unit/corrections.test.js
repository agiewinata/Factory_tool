// Payments in parts, names that are nearly the same, corrected records, and looking back by month.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';
import { receiptText } from '../../src/lib/receipt.ts';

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

test('months: first and last day, and the ones before this one', () => {
  assert.deepEqual(M.monthDays('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(M.monthDays('2026-12'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(M.monthsBack('2026-02-28', 4), ['2026-02', '2026-01', '2025-12', '2025-11']);
});
