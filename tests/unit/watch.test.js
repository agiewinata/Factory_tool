// The sums behind the oversight screen: approvals, cash counts and warning signs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';

const now = Date.parse('2026-12-24T05:00:00Z'); // 12:00 in Jakarta
const at = (daysAgo, hourJkt = 10) => new Date(Date.parse(`${M.addDays(M.dayKey(now), -daysAgo)}T${String(hourJkt).padStart(2, '0')}:00:00+07:00`)).toISOString();
const mill = { id: 'm1', name: 'Indramayu' };
const buy = (o) => ({ id: o.id || Math.random().toString(36).slice(2), mill_id: 'm1', farmer_id: 'f1', gross_kg: 1000, net_kg: 1000, price_per_kg: 7000, total_rp: 7000000, advance_rp: 0, paid: false, created_by: 'u1', created_at: at(10), ...o });

test('waiting advances and expenses do not count until the owner approves them', () => {
  const data = {
    advBal: [], buys: [],
    advances: [{ id: 'a1', farmer_id: 'f1', kind: 'give', amount_rp: 500, approved_at: null, _pending: true, created_at: at(0) }, { id: 'a2', farmer_id: 'f1', kind: 'give', amount_rp: 200, _pending: true, created_at: at(0) }],
    expenses: [{ id: 'e1', mill_id: 'm1', kind: 'diesel', amount_rp: 900, spent_on: M.dayKey(now), approved_at: null, created_at: at(0) }, { id: 'e2', mill_id: 'm1', kind: 'diesel', amount_rp: 100, spent_on: M.dayKey(now), approved_at: at(0), created_at: at(0) }],
  };
  assert.equal(M.advanceLeft(data).get('f1').left, 200);
  const x = M.expenseSummary(data, ['m1'], M.dayKey(now), 30);
  assert.equal(x.total, 100);
  assert.equal(x.rows.length, 2, 'the waiting one still shows in the list');
});

test('approvals: what waits for the owner, and which payments need a yes', () => {
  const data = {
    advances: [{ id: 'a1', mill_id: 'm1', farmer_id: 'f1', kind: 'give', amount_rp: 5e6, approved_at: null, created_at: at(1) }, { id: 'a2', mill_id: 'm1', farmer_id: 'f1', kind: 'give', amount_rp: 5e6, approved_at: at(1), created_at: at(1) }],
    expenses: [{ id: 'e1', mill_id: 'm1', kind: 'repair', amount_rp: 3e6, approved_at: null, created_at: at(1) }, { id: 'e2', mill_id: 'm9', kind: 'repair', amount_rp: 3e6, approved_at: null, created_at: at(1) }],
    buys: [buy({ id: 'b1' }), buy({ id: 'b2', paid: true }), buy({ id: 'b3', pay_ok_at: at(0) }), buy({ id: 'b4', total_rp: 900000, net_kg: 100 }), buy({ id: 'b5', advance_rp: 6500000 })],
    owedBuys: [buy({ id: 'b1' })],
  };
  const ok = M.approvals(data, ['m1'], 1e6);
  assert.deepEqual(ok.adv.map((r) => r.id), ['a1']);
  assert.deepEqual(ok.exp.map((r) => r.id), ['e1'], 'another mill\'s expense is not shown');
  assert.deepEqual(ok.pay.map((r) => r.id), ['b1'], 'paid, cleared, small and mostly-advance purchases need no yes');
  assert.equal(M.approvals(data, ['m1'], null).pay.length, 0, 'with no limit nothing waits');
});

test('cash counts: the difference from what should be there', () => {
  const data = { cash: [{ id: 'c1', mill_id: 'm1', counted_rp: 1000000, expected_rp: null, created_at: at(2) }, { id: 'c2', mill_id: 'm1', counted_rp: 800000, expected_rp: 950000, created_at: at(1), created_by: 'u2' }] };
  const rows = M.cashRows(data, ['m1']);
  assert.deepEqual(rows.map((r) => [r.id, r.diff]), [['c2', -150000], ['c1', null]]);
  const sig = M.signals({ ...data, buys: [], runs: [], sales: [], expenses: [], advances: [], adj: [], stock: [] }, [mill], now);
  assert.deepEqual(sig.map((s) => [s.kind, s.short, s.by]), [['cashShort', 150000, 'u2']]);
  const small = { cash: [{ id: 'c3', mill_id: 'm1', counted_rp: 945000, expected_rp: 950000, created_at: at(0) }] };
  assert.equal(M.signals({ ...small, buys: [], runs: [] }, [mill], now).length, 0, 'small change is not raised');
});

test('warning signs: missing rice, high prices, the same weight twice, night records, many deletions', () => {
  const runs = [1, 2, 3, 4, 5, 6].map((k) => ({ id: 'r' + k, mill_id: 'm1', paddy_kg: 1000, rice_kg: 630, created_at: at(k + 8), created_by: 'u1' }));
  runs.push({ id: 'rlow', mill_id: 'm1', paddy_kg: 1000, rice_kg: 560, created_at: at(1), created_by: 'u3' });
  const buys = [1, 2, 3, 4, 5].map((k) => buy({ id: 'n' + k, farmer_id: 'f' + k, gross_kg: 900 + k, created_at: at(k + 8) }));
  buys.push(buy({ id: 'high', farmer_id: 'f9', gross_kg: 777, price_per_kg: 8500, created_at: at(2) }));
  buys.push(buy({ id: 't1', farmer_id: 'f7', gross_kg: 1234, created_at: at(1, 9) }), buy({ id: 't2', farmer_id: 'f7', gross_kg: 1234, created_at: at(1, 15) }));
  buys.push(buy({ id: 'late', farmer_id: 'f8', gross_kg: 555, created_at: at(3, 23), created_by: 'u4' }));
  const adj = [{ id: 'j1', mill_id: 'm1', item: 'rice', kg: -500, created_at: at(2), created_by: 'u5' }, { id: 'j2', mill_id: 'm1', item: 'rice', kg: -20, created_at: at(2) }];
  const activity = [1, 2, 3].map((k) => ({ id: k, user_id: 'u6', at: at(k), changed: ['deleted_at'], fields: { mill_id: 'm1' } }));
  const data = { buys, runs, sales: [], expenses: [], advances: [], adj, activity, cash: [], stock: [{ mill_id: 'm1', item: 'rice', kg: 10000 }] };
  const sig = M.signals(data, [mill], now);
  const kinds = sig.map((s) => s.kind).sort();
  assert.deepEqual(kinds, ['manyHides', 'night', 'priceHigh', 'recountShort', 'twice', 'yieldDrop']);
  assert.equal(sig.find((s) => s.kind === 'yieldDrop').by, 'u3');
  assert.equal(sig.find((s) => s.kind === 'recountShort').kg, 500);
  assert.equal(sig.find((s) => s.kind === 'twice').id, 'twice:t2');
  assert.equal(sig.find((s) => s.kind === 'night').by, 'u4');
  assert.equal(sig.find((s) => s.kind === 'manyHides').count, 3);
  assert.ok(sig.findIndex((s) => s.level === 'warn') > sig.findIndex((s) => s.level === 'bad'), 'worst first');
});

test('staff names come from their email', () => {
  const names = M.peopleNames({ people: [{ user_id: 'u1', email: 'budi@pb.co' }], activity: [{ user_id: 'u2', email: 'sari@pb.co' }] });
  assert.equal(names.get('u1'), 'budi');
  assert.equal(names.get('u2'), 'sari');
});
