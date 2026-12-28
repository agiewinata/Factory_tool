// The sample mill of the demo: at any hour and on any day its pages must tell one believable story.
// The demo's own "server" (lib/preview.ts) makes it here, the same way as in a browser.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/ts-hooks.js';

process.env.NEXT_PUBLIC_PREVIEW = '1';
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
const demo = await import('../../src/lib/preview.ts');
const M = await import('../../src/lib/model.ts');
const { sampleSteps } = await import('../../src/lib/sample.ts');

/** Opens the demo at a moment (Jakarta time), and gives what its pages work with. */
async function openAt(when, { fresh = true } = {}) {
  if (fresh) kept.clear();
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: Date.parse(`${when}:00+07:00`) });
  const me = await demo.seed(), data = await demo.answer('sync', {}), [mill] = data.mills, now = Date.now();
  return { me, data, mill, now, snap: M.millSnapshot(data, mill, now), signs: M.signals(data, [mill], now) };
}
const within = (x, from, to, what) => assert.ok(x >= from && x <= to, `${what}: ${x} is not between ${from} and ${to}`);
const sum = (rows, f) => rows.reduce((a, r) => a + Number(f(r)), 0);
/** In the night, early, in the afternoon, on a Sunday, on the first of a month, and in another season. */
const MOMENTS = ['2026-12-28T00:03', '2026-12-28T07:10', '2026-12-28T16:20', '2026-12-27T13:00', '2027-01-01T09:30', '2027-06-15T21:45'];

for (const when of MOMENTS) test(`the sample mill makes sense when it is opened at ${when}`, async () => {
  const { me, data, mill, now, snap, signs } = await openAt(when), { terms, stock } = snap;
  // The stock is what came in minus what went out, and there is never less than nothing.
  assert.equal(stock.paddy, sum(data.adj.filter((r) => r.item === 'paddy'), (r) => r.kg) + sum(data.buys, (r) => r.net_kg) - sum(data.runs, (r) => r.paddy_kg));
  assert.equal(stock.rice, sum(data.adj.filter((r) => r.item === 'rice'), (r) => r.kg) + sum(data.runs, (r) => r.rice_kg) - sum(data.sales.filter((r) => r.item === 'rice'), (r) => r.kg));
  within(stock.paddy, 5000, 60000, 'paddy in stock'); within(stock.rice, 2000, 35000, 'rice in stock');
  for (const item of ['broken', 'bran', 'husk']) within(stock[item], 0, 15000, `${item} in stock`);
  // What mills in West Java saw at the end of 2026 (see sample/facts.ts).
  within(terms.paddy, 8300, 9000, 'paddy price'); within(terms.sell, 15000, 15500, 'rice price'); within(terms.yield, 54, 56.5, 'yield');
  assert.ok(terms.procReal, 'the milling cost comes from the expenses'); within(terms.proc, 480, 760, 'milling cost'); within(snap.margin, 120, 450, 'profit per kg');
  within(data.runs.length / 77, 2, 3.2, 'batches a day'); within(snap.riceKg, 1000, mill.capacity_t_day * 1000, 'rice today');
  for (const r of data.runs) assert.ok(r.rice_kg + r.broken_kg + r.bran_kg + r.husk_kg < r.paddy_kg * 0.9, 'some of it is water');
  // The cash box adds up: every count but the last is right to the last thousands.
  const [last, ...counts] = M.cashRows(data, [mill.id]);
  within(last.diff, -153000, -147000, 'short at the last count');
  for (const c of counts.slice(0, -1)) within(c.diff, -3000, 3000, `cash on ${c.created_at}`);
  // Nothing is still to come, and there is something on every page.
  for (const list of [data.buys, data.runs, data.sales, data.expenses, data.cash, data.gate, data.activity]) {
    assert.ok(list.length > 1);
    for (const r of list) assert.ok(Date.parse(r.at ?? r.created_at) <= now, 'a record from later today');
  }
  const owed = M.owed(data, [mill.id], now), left = [...M.advanceLeft(data).values()].filter((x) => x.left > 0);
  within(owed.farmers.rows.length, 1, 12, 'farmers to pay'); within(owed.buyers.rows.length, 3, 16, 'buyers who owe'); within(left.length, 2, 5, 'farmers with an advance');
  within(M.approvals(data, [mill.id], me.orgs[0].approve_over_rp).count, 1, 7, 'what waits for the owner');
  assert.equal(M.gateQueue(data, [mill.id], now).length, 2);
  // A few warnings, each of another kind.
  assert.deepEqual(signs.map((s) => s.kind).sort(), ['cashShort', 'priceHigh', 'yieldDrop']);
  const alerts = M.alerts(data, [snap], null, now).map((a) => a.kind);
  assert.deepEqual(alerts.sort(), ['orderDue', 'permit', 'serviceSoon']);
});

test('each person at the sample mill writes down their own work', async () => {
  const { data } = await openAt('2026-12-28T16:20'), names = M.peopleNames(data), who = (rows) => [...new Set(rows.map((r) => names.get(r.created_by)))].sort();
  assert.deepEqual([who(data.runs), who(data.cash)], [['dedi'], ['yuni']]);
  assert.ok(who(data.buys).includes('rina') && who(data.sales).includes('wawan'));
  assert.ok(new Set(data.activity.map((a) => a.email)).size >= 4);
});

test('what someone records in the demo is still there, and a later day is never empty', async () => {
  const { mill } = await openAt('2026-12-28T16:20');
  await demo.answer('expenses', { method: 'POST', body: { id: 'mine', mill_id: mill.id, kind: 'other', amount_rp: 123000, spent_on: '2026-12-28', how: 'cash' } });
  assert.equal((await openAt('2026-12-28T17:00', { fresh: false })).data.expenses.find((r) => r.id === 'mine').spent_on, '2026-12-28');
  const later = await openAt('2026-12-31T08:00', { fresh: false });
  assert.equal(later.data.expenses.find((r) => r.id === 'mine').spent_on, '2026-12-31');
  assert.ok(later.snap.riceKg > 0);
  for (const r of [...later.data.buys, ...later.data.sales]) assert.ok(Date.parse(r.created_at) <= later.now);
});

test('no step of the sample comes before the record it changes, in a whole year of days', () => {
  for (let d = 0; d < 365; d += 1) {
    const now = Date.parse('2027-01-01T00:00:00+07:00') + d * 86400000 + ((d * 7919) % 1440) * 60000, known = new Set(['org', 'mill', 'machine']);
    let last = 0;
    for (const { id, change } of sampleSteps({ orgId: 'org', millId: 'mill', now, days: 60, lang: 'en', newId: () => `n${++last}`, hasStaff: true }, [{ id: 'machine', name: 'Pemutih' }])) {
      assert.ok(!change || known.has(id));
      known.add(id);
    }
  }
});
