// Permits and the 0.5% final income tax worked out from the sales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../src/lib/model.ts';

const NOW = Date.parse('2026-12-24T03:00:00Z'); // 10:00 in Jakarta
const jt = (x) => x * 1e6;

test('a person: the first Rp500 juta of the year are free, then 0.5% of the rest', () => {
  const s = { entity: 'person', regime: 'final05', prior_year: 2026, prior_turnover_rp: jt(480) };
  const p = M.taxPlan(s, 2026, 12, [{ month: '2026-12', total_rp: jt(50), other_rp: jt(2) }]);
  assert.equal(p.final, true);
  assert.equal(p.base, jt(30));
  assert.equal(p.tax, 150000);
  assert.equal(p.freeLeft, 0);
  assert.equal(p.otherRp, jt(2));
  // well past the free part: all of the month is taxed
  const q = M.taxPlan(s, 2026, 12, [{ month: '2026-11', total_rp: jt(100) }, { month: '2026-12', total_rp: jt(40) }]);
  assert.equal(q.beforeRp, jt(580)); assert.equal(q.base, jt(40)); assert.equal(q.tax, 200000);
  // below the free part: nothing to pay, and what is left of it
  const r = M.taxPlan({ ...s, prior_turnover_rp: 0 }, 2026, 12, [{ month: '2026-12', total_rp: jt(120) }]);
  assert.equal(r.tax, 0); assert.equal(r.freeLeft, jt(380));
  // last year's prior sales do not count this year
  assert.equal(M.taxPlan({ ...s, prior_year: 2025 }, 2026, 12, [{ month: '2026-12', total_rp: jt(50) }]).tax, 0);
  // sales still on the phone count too
  const pend = M.taxPlan(s, 2026, 12, [], [{ created_at: '2026-12-20T05:00:00Z', kg: 1000, price_per_kg: 30000, item: 'rice' }]);
  assert.equal(pend.monthRp, jt(30)); assert.equal(pend.tax, 50000);
  // tax is rounded down to whole rupiah
  assert.equal(M.taxPlan({ ...s, prior_turnover_rp: jt(500) }, 2026, 12, [{ month: '2026-12', total_rp: 199 }]).tax, 0);
});

test('companies: no free part, and only for some years; new CV, firma and PT cannot use it', () => {
  const sales = [{ month: '2026-12', total_rp: jt(100) }];
  const cv = M.taxPlan({ entity: 'cv', regime: 'final05', registered_on: '2024-01-10' }, 2026, 12, sales);
  assert.deepEqual([cv.final, cv.tax, cv.until, cv.why], [true, 500000, 2027, null]);
  const newCv = M.taxPlan({ entity: 'cv', regime: 'final05', registered_on: '2026-05-01' }, 2026, 12, sales);
  assert.deepEqual([newCv.final, newCv.tax, newCv.why], [false, 0, 'newBadan']);
  const oldPt = M.taxPlan({ entity: 'pt', regime: 'final05', registered_on: '2022-03-01' }, 2026, 12, sales);
  assert.deepEqual([oldPt.final, oldPt.until, oldPt.why], [false, 2024, 'yearsUsed']);
  const kop = M.taxPlan({ entity: 'koperasi', regime: 'final05', registered_on: '2026-06-01' }, 2026, 12, sales);
  assert.deepEqual([kop.final, kop.until], [true, 2029]);
  assert.equal(M.taxPlan({ entity: 'firma', regime: 'final05' }, 2026, 12, sales).why, 'regDate');
  assert.equal(M.taxPlan({ entity: 'pt_one', regime: 'final05' }, 2026, 12, sales).why, 'ptOne');
  assert.equal(M.taxPlan({ entity: 'cv', regime: 'normal', registered_on: '2026-05-01' }, 2026, 12, sales).why, null);
});

test('above Rp4,8 miliar a year it warns, and the month paid now is due on the 15th', () => {
  const big = Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, total_rp: jt(450) }));
  const p = M.taxPlan({ entity: 'person', regime: 'final05' }, 2026, 12, big);
  assert.equal(p.over, true);
  const last = M.taxPlan({ entity: 'person', regime: 'final05' }, 2027, 1, big);
  assert.equal(last.overLast, true);
  const t = M.taxMonth({ entity: 'person', regime: 'final05', pph21_monthly: 1000 }, NOW, [{ month: '2026-12', total_rp: jt(600) }]);
  assert.equal(t.payBy, '2027-01-15');
  assert.equal(t.items[0].key, 'final');
  assert.equal(t.items[0].rp, 500000);
  assert.equal(t.total, 501000);
  // normal rates use the typed PPh 25 instead
  const n = M.taxMonth({ regime: 'normal', pph25_monthly: 7000 }, NOW, [{ month: '2026-12', total_rp: jt(600) }]);
  assert.deepEqual(n.items.map((i) => i.key), ['pph25', 'pph21', 'pph23', 'ppn']);
  assert.equal(n.total, 7000);
});

test('the yearly tax return: persons by 31 March, companies by 30 April', () => {
  assert.deepEqual(M.yearlyReturn('person', NOW), { year: 2026, due: '2027-03-31', daysLeft: 97 });
  assert.equal(M.yearlyReturn('cv', NOW).due, '2027-04-30');
  assert.deepEqual(M.yearlyReturn('person', Date.parse('2027-03-25T03:00:00Z')), { year: 2026, due: '2027-03-31', daysLeft: 6 });
  const a = M.alerts({}, [], M.taxMonth({ entity: 'person' }, Date.parse('2027-03-25T03:00:00Z')), Date.parse('2027-03-25T03:00:00Z'));
  assert.equal(a.find((x) => x.kind === 'yearly')?.days, 6);
});

test('permits: soonest first, warned 30 days ahead, ended ones in red, other mills left out', () => {
  const data = { permits: [
    { id: 'a', org_id: 'o', mill_id: null, kind: 'nib', name: 'NIB', expires_on: null },
    { id: 'b', org_id: 'o', mill_id: 'm1', kind: 'scale', name: 'Tera', expires_on: '2027-01-10' },
    { id: 'c', org_id: 'o', mill_id: null, kind: 'env', name: 'SPPL', expires_on: '2026-12-20' },
    { id: 'd', org_id: 'o', mill_id: null, kind: 'land', name: 'PBB', expires_on: '2027-02-10' },
    { id: 'e', org_id: 'o', mill_id: 'm2', kind: 'k3', name: 'K3', expires_on: '2026-12-25' },
    { id: 'f', org_id: 'o', mill_id: null, kind: 'bpjs', name: 'BPJS', expires_on: '2026-12-25', deleted_at: '2026-12-01T00:00:00Z' },
  ] };
  const rows = M.permitRows(data, ['m1'], NOW);
  assert.deepEqual(rows.map((r) => [r.id, r.state, r.daysLeft]), [['c', 'gone', -4], ['b', 'soon', 17], ['d', 'soon', 48], ['a', 'none', null]]);
  const al = M.alerts(data, [{ id: 'm1', name: 'H', machines: [], stock: { paddy: 0, rice: 0 }, margin: null }], null, NOW).filter((x) => x.kind === 'permit');
  assert.deepEqual(al.map((x) => [x.name, x.level]), [['SPPL', 'bad'], ['Tera', 'warn']]);
});
