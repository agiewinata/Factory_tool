// Money fixes: the price that is filled in, a price with a zero too many, cash or transfer, and a record that was put right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';
import '../../scripts/ts-hooks.js';

const { lastPrice, withPrice, typeKey, fixFlow, num } = await import('../../src/lib/flow.ts');
const { buySums, checkStep, oddPrice } = await import('../../src/lib/flow-check.ts');
const { cashExpected, effects } = await import('../../src/lib/preview-rules.ts');
const { formats } = await import('../../src/lib/format.ts');

const at = (day, hhmm = '09:00') => new Date(`${day}T${hhmm}:00+07:00`).toISOString();

test('the price that is filled in is the last one of the same thing, for the same buyer first, and never made up', () => {
  const sale = (id, item, buyer_id, price_per_kg, created_at, more) => ({ id, mill_id: 'm1', item, buyer_id, price_per_kg, created_at, ...more });
  const app = { data: { buys: [], sales: [sale('1', 'rice', 'b1', 13000, '1'), sale('2', 'bran', 'b1', 3200, '2'), sale('3', 'bran', 'b2', 3500, '3'), sale('4', 'bran', 'b2', 9999, '4', { deleted_at: '5' })] } };
  const flow = (more) => ({ kind: 'sell', mill: 'm1', item: 'rice', who: null, wrong: null, price: '', suggested: ['price'], ...more });
  assert.equal(lastPrice(app, flow()), 13000);
  assert.equal(lastPrice(app, flow({ item: 'bran' })), 3500);
  assert.equal(lastPrice(app, flow({ item: 'bran', who: 'b1' })), 3200);
  assert.equal(withPrice(app, flow({ item: 'husk', price: '13000' })).price, '', 'husk was never sold: no price of rice for it');
  assert.equal(withPrice(app, flow({ kind: 'buy' })).price, '');
  assert.equal(withPrice(app, flow({ item: 'bran', price: '4000', suggested: [] })).price, '4000', 'what someone typed stays');
  assert.equal(withPrice(app, flow({ item: 'bran', price: '4000', wrong: { id: '9' } })).price, '4000', 'and what was saved');
});

test('the first number typed replaces the price that was filled in, so 7500 never becomes 75007500 or 75000', () => {
  const start = { kind: 'buy', step: 4, price: '7500', suggested: ['price'], err: '' };
  const type = (digits) => [...digits].reduce(typeKey, start).price;
  assert.equal(type('7600'), '7600');
  assert.equal(type('⌫'), '750', 'the last number can also be wiped out');
  assert.equal(type('⌫5'), '7505');
});

test('a price with a zero too many or too few is asked about', () => {
  const s = (paddy, sell = 13000) => ({ terms: { paddy, sell }, mill: { hpp_per_kg: 6500, het_per_kg: 13500 } });
  const app = { data: { buys: [], sales: [{ id: '1', mill_id: 'm1', item: 'bran', price_per_kg: 3000, created_at: '1' }] } };
  const odd = (kind, price, mill = s(7500), more = {}) => oddPrice(app, { kind, mill: 'm1', item: 'rice', price: String(price), wrong: null, ...more }, mill);
  assert.deepEqual([75000, 750, 7600, 9000].map((x) => odd('buy', x)), [7500, 7500, null, null]);
  assert.equal(odd('buy', 75000, s(null)), 6500, 'nothing bought yet: compared with the HPP');
  assert.deepEqual([129000, 12900].map((x) => odd('sell', x)), [13000, null]);
  assert.deepEqual([13000, 3200].map((x) => odd('sell', x, s(7500), { item: 'bran' })), [3000, null]);
  assert.equal(odd('sell', 13000, s(7500), { item: 'husk' }), null, 'nothing to compare with');
  assert.equal(odd('mill', 0), null);
});

test('only cash goes through the cash box, and only since the last count', () => {
  const paid = (paid_how, day, more) => ({ mill_id: 'm1', total_rp: 1000000, paid: true, paid_how, paid_at: at(day), ...more });
  const spent = (how, amount_rp, more) => ({ mill_id: 'm1', amount_rp, how, approved_at: at('2026-12-21'), ...more });
  const data = {
    cash: [{ mill_id: 'm1', counted_rp: 9000000, created_at: at('2026-12-20', '17:00') }],
    buys: [paid('cash', '2026-12-21'), paid('transfer', '2026-12-21'), paid('cash', '2026-12-19'), paid('cash', '2026-12-21', { deleted_at: at('2026-12-22') }), paid(undefined, '2026-12-21', { advance_rp: 300000 })],
    sales: [paid('cash', '2026-12-22', { total_rp: 3000000 }), paid('transfer', '2026-12-22', { total_rp: 8000000 })],
    expenses: [spent('cash', 400000), spent('transfer', 900000)],
    advances: [spent('cash', 100000, { kind: 'give' }), spent('transfer', 70000, { kind: 'give' }), spent('cash', 50000, { kind: 'repay' })],
  };
  const { parts, expected_rp } = cashExpected(data, { mill_id: 'm1' }, at('2026-12-23'));
  assert.deepEqual(parts, { opening: 9000000, sales: 3000000, repaid: 50000, paddy: 1700000, expenses: 400000, advances: 100000 });
  assert.equal(expected_rp, 9850000);
});

test('a purchase that was typed wrongly opens with everything that was typed, and gives its advance back first', () => {
  const wrong = { id: 'b1', mill_id: 'm1', farmer_id: 'f1', who: 'Pak Asep', gross_kg: '3971.0', moisture_pct: '22.4', deduction_kg: 40, price_per_kg: 75000, advance_rp: 200000, paid: true, paid_how: 'transfer', created_at: at('2026-12-20') };
  const app = { S: { mill: 'm1' }, V: { millsWhere: () => [{ id: 'm1' }], advLeft: new Map([['f1', { left: 100000 }]]) }, data: { buys: [wrong], sales: [] } };
  const flow = fixFlow(app, 'buy', wrong);
  assert.deepEqual([flow.step, flow.kg, flow.moisture, flow.price, flow.extra.deduction, flow.who, flow.whoName, flow.paid], [5, '3971', '22,4', '75000', '40', 'f1', 'Pak Asep', 'transfer']);
  assert.deepEqual((({ left, take }) => [left, take])(buySums(app, flow)), [300000, 200000]);
  assert.equal(num(typeKey({ ...flow, step: 4 }, '7').price), 7, 'typing replaces the wrong number');
  const sale = fixFlow(app, 'sell', { id: 's1', mill_id: 'm1', buyer_id: 'y1', who: 'Toko', item: 'bran', kg: 500, price_per_kg: 3000, created_at: at('2026-12-20') });
  assert.deepEqual([sale.step, sale.item, sale.paid, sale.order], [4, 'bran', null, '']);
  const left = { ...app, V: { snapOf: () => ({ stock: { bran: 100 } }) }, t: (key) => key };
  assert.equal(checkStep(left, { ...sale, step: 2, kg: '600' }), '', 'what the wrong sale took is there again');
  assert.equal(checkStep(left, { ...sale, step: 2, kg: '601' }), 'stockLow');
});

test('a record that was put right is not a deleted one', () => {
  const change = (row_id, changed = ['deleted_at']) => ({ id: 1, table_name: 'paddy_purchases', action: 'UPDATE', row_id, changed });
  const data = { buys: [{ id: 'new', replaces: 'old' }], runs: [], sales: [] };
  assert.equal(M.fixOf(data, change('old')).id, 'new');
  assert.deepEqual([change('old'), change('gone'), change('old', ['paid'])].map((a) => M.isDelete(data, a)), [false, true, false]);
});

test('the demo takes a wrong record out of the stock and the advance again', () => {
  const data = { orgId: 'o', stock: [{ mill_id: 'm1', item: 'paddy', kg: 1000 }], advBal: [{ farmer_id: 'f1', left_rp: 0 }] };
  effects(data, 'paddy_purchases', { mill_id: 'm1', farmer_id: 'f1', net_kg: 400, advance_rp: 50 }, -1);
  assert.deepEqual([data.stock[0].kg, data.advBal[0].left_rp], [600, 50]);
});

test('money under a million is written in full, from a million up in millions', () => {
  const { jt } = formats('id');
  assert.deepEqual([350000, 999999, -350000, 0, null, 1000000, 7300000, -12500000].map(jt), ['Rp350.000', 'Rp999.999', '−Rp350.000', 'Rp0', '–', 'Rp1,0 jt', 'Rp7,3 jt', '−Rp12,5 jt']);
});
