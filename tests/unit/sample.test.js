// The sample mills of the demo: at any hour and on any day its pages must tell one believable story.
// The demo's own "server" (lib/preview.ts) makes it here, the same way as in a browser.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/ts-hooks.js';

process.env.NEXT_PUBLIC_PREVIEW = '1';
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
const demo = await import('../../src/lib/preview.ts');
const M = await import('../../src/lib/model.ts');
const { MILLS, sampleSteps } = await import('../../src/lib/sample.ts');

/** Opens the demo at a moment (Jakarta time), and gives what its pages work with. */
async function openAt(when, { fresh = true } = {}) {
  if (fresh) kept.clear();
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: Date.parse(`${when}:00+07:00`) });
  await demo.seed();
  const all = await demo.answer('sync', {}), now = Date.now();
  /** What the pages of one mill work with. */
  const at = (mill) => { const data = M.ofMill(all, mill.id); return { data, mill, snap: M.millSnapshot(data, mill, now), signs: M.signals(data, [mill], now) }; };
  return { all, now, at, ...at(all.mills[0]) };
}
const within = (x, from, to, what) => assert.ok(x >= from && x <= to, `${what}: ${x} is not between ${from} and ${to}`);
const sum = (rows, f) => rows.reduce((a, r) => a + Number(f(r)), 0);
/** In the night, early, in the afternoon, on a Sunday, on the first of a month, and in another season. */
const MOMENTS = ['2026-12-28T00:03', '2026-12-28T07:10', '2026-12-28T16:20', '2026-12-27T13:00', '2027-01-01T09:30', '2027-06-15T21:45'];

/** What each mill has to look at: its warning signs and its alerts. */
const TO_CHECK = {
  Karawang: [['cashShort', 'priceHigh', 'typedWeight', 'yieldDrop'], ['buyerLate', 'harvest', 'orderDue', 'permit', 'serviceSoon', 'tollTerms']],
  Cianjur: [['dryLoss', 'yieldDrop'], ['orderDue', 'permit', 'tollHand']], Purwakarta: [['yieldDrop'], ['permit', 'service']],
};

for (const when of MOMENTS) test(`the sample mills make sense when they are opened at ${when}`, async () => {
  const { all, now, at } = await openAt(when);
  assert.equal(all.mills.length, 3);
  for (const [i, facts] of MILLS.entries()) {
    const { data, mill, snap, signs } = at(all.mills[i]), { terms, stock } = snap, { size } = facts;
    for (const item of ['paddy', 'rice', 'broken', 'bran', 'husk']) within(stock[item], 0, 65000 * size, `${item} in stock at ${mill.name}`);
    within(stock.paddy, 5000 * size, 65000 * size, 'paddy in stock'); within(stock.rice, 1500 * size, 38000 * size, 'rice in stock');
    // What mills in West Java saw at the end of 2026 (see sample/facts.ts).
    within(terms.paddy, 8300, 9000, 'paddy price'); within(terms.sell, 14900, 15700, 'rice price'); within(terms.yield, 54, 56.5, 'yield');
    assert.ok(terms.procReal, 'the milling cost comes from the expenses'); within(terms.proc, 480, 800, 'milling cost'); within(snap.margin, 60, 480, `profit per kg at ${mill.name}`);
    within(data.runs.length / 77, 2, 3.2, 'batches a day'); within(snap.riceKg, 1000 * size, mill.capacity_t_day * 1000, 'rice today');
    for (const r of data.runs) assert.ok(r.rice_kg + r.broken_kg + r.bran_kg + r.husk_kg < r.paddy_kg * 0.9, 'some of it is water');
    // The cash box adds up: every count is right to the last thousands, but for the last one at the first mill.
    const counts = M.cashRows(data, [mill.id]);
    if (!i) within(counts.shift().diff, -153000, -147000, 'short at the last count');
    for (const c of counts.slice(0, -1)) within(c.diff, -3000, 3000, `cash on ${c.created_at}`);
    // Nothing is still to come, and there is something on every page.
    for (const list of [data.buys, data.runs, data.sales, data.expenses, data.cash, data.gate, data.activity]) {
      assert.ok(list.length > 1);
      for (const r of list) assert.ok(Date.parse(r.at ?? r.created_at) <= now, 'a record from later today');
    }
    const owed = M.owed(data, [mill.id], now), left = [...M.advanceLeft(data).values()].filter((x) => x.left > 0);
    within(owed.farmers.rows.length, i ? 0 : 1, 14, 'farmers to pay'); within(owed.buyers.rows.length, 2, 16, 'buyers who owe'); within(left.length, 1, 5, 'farmers with an advance');
    if (!i) within(M.approvals(data, [mill.id], mill.approve_over_rp).count, 1, 7, 'what waits for the owner');
    assert.equal(M.gateQueue(data, [mill.id], now).length, 2);
    const kinds = M.alerts(data, [snap], null, now).map((a) => a.kind);
    assert.deepEqual([[...new Set(signs.map((s) => s.kind))].sort(), kinds.sort()], TO_CHECK[mill.name], mill.name);
    const farmers = M.farmerRows(data);
    assert.equal(farmers.length, facts.farmers.length);
    assert.ok(farmers.every((f) => f.mill_id === mill.id && f.loads > 10 && f.soldKg > 10000), 'every farmer sold a lot in more than a year');
    assert.ok(M.noticeRows(data, 'report', now).length > 0);
    // Paddy of others, the dryer, quality sheets, harvests, buyers and the bank: each page has something, and it adds up.
    const lots = M.lotRows(data, now), all90 = lots.filter((l) => l.days < 80), dried = M.dryRows(data, now), sheets = M.sheetRows(data), fields = M.plantingRows(data, now), owing = M.buyerRows(data, [mill.id], now);
    within(all90.length, 7, 14, 'lots of others'); assert.ok(lots.some((l) => l.state !== 'done') && lots.filter((l) => l.state === 'done').length > 3, 'some are open, some are done');
    for (const l of lots.filter((x) => x.terms && x.runs.length)) { within(l.riceKg / l.milledKg, 0.53, 0.59, 'rice from paddy of others'); assert.ok(l.left.rice >= 0 && l.feeLeft >= 0); }
    within(sheets.length, 60, 190, 'quality sheets'); assert.ok(sheets.every((s) => s.grade) && sheets.some((s) => s.grade === 'premium') && sheets.some((s) => s.grade === 'medium'), 'most rice is premium or medium');
    within(dried.filter((d) => !d.done_at).length, 1, 1, 'what is in the dryer'); within(dried.length, 45, 56, 'loads of the dryer');
    for (const d of dried.filter((x) => x.done_at)) within(d.lostPct, 0, 4, 'what was lost in the dryer');
    within(fields.length, facts.plantings.length, facts.plantings.length, 'fields'); assert.ok(M.harvestWeeks(fields, now).reduce((a, w) => a + w.kg, 0) > 0);
    assert.ok(Math.abs(sum(owing, (b) => b.owes) - owed.buyers.total) < 2, 'the buyers page and the payments page say the same');
    within(owing.filter((b) => b.lateRp > 0).length, i ? 0 : 1, i ? 0 : 1, 'buyers who are late'); assert.ok(!owing.some((b) => b.over));
    assert.equal(data.debts.length, 1);
  }
});

test('the older numbers of the demo fit the records', async () => {
  const { all, now } = await openAt('2026-12-28T16:20'), today = M.dayKey(now), ids = all.mills.map((m) => m.id);
  assert.equal(all.firstYear, 2025);
  const books = await demo.answer('books', { query: { year: '2026' } }), last = await demo.answer('books', { query: { year: '2025' } });
  const older = { ...all, orgId: 'demo', older: [...last.days, ...books.days] };
  // The last weeks come out the same from the records as from the totals of the server.
  for (const row of books.days.filter((r) => r.day > M.addDays(today, -60))) {
    const day = M.windowSum(all, [row.mill_id], row.day, 1);
    for (const [key, value] of Object.entries(row)) if (typeof value === 'number') within(day[key], value - 1, value + 1, `${key} on ${row.day}`);
  }
  const year = M.profitDays(older, all.mills, '2026-01-01', '2026-12-31'), total = M.profitTotal(year);
  within(total.good / total.days, 0.55, 0.9, 'days with a profit'); within(total.rp, 5e8, 3e9, 'profit of a year');
  const { months, year: whole } = M.bookYear(books, ids);
  within(whole.profit / total.rp, 0.7, 1.6, 'the books and the calendar tell the same story');
  assert.equal(Math.round(whole.profit), Math.round(sum(months, (m) => m.profit)));
  within(whole.moneyIn / whole.income, 0.97, 1.03, 'most sales are paid');
  // The report for a bank: twelve whole months, the same numbers as the books, and a position that is worth something.
  const bank = M.bankYear([last, books], ids, now);
  assert.equal(bank.months.length, 12); assert.deepEqual([bank.months[0].year, bank.months[0].month, bank.months[11].month], [2025, 12, 11]);
  within(bank.months[5].profit, months[4].profit - 1, months[4].profit + 1, 'May in the report and in the books'); within(bank.good, 8, 12, 'good months');
  const place = M.bankPosition(all, all.mills, now);
  within(place.stock, 5e8, 3e9, 'what the stock cost'); assert.ok(place.net > 0 && place.cash > 0 && place.permits.length > 5 && place.farmers === 28);
  assert.ok(whole.toll > 2e7, 'milling for others brings something in'); within(whole.toll / whole.income, 0.0005, 0.03, 'but it is a small part');
  // A whole year of records of one mill, and nothing of the others.
  const { rows } = await demo.answer('history', { query: { mill: ids[1], kind: 'buys', year: '2026' } });
  assert.ok(rows.length > 1000 && rows.every((r) => r.mill_id === ids[1] && M.dayKey(r.created_at).startsWith('2026')));
});

test('each person at the sample mill writes down their own work', async () => {
  const { all, data } = await openAt('2026-12-28T16:20'), names = M.peopleNames(data), who = (rows) => [...new Set(rows.map((r) => names.get(r.created_by)))].sort();
  assert.deepEqual([who(data.runs), who(data.cash)], [['dedi'], ['yuni']]);
  assert.deepEqual([...new Set(M.ofMill(all, all.mills[1].id).runs.map((r) => names.get(r.created_by)))], ['tono'], 'another mill, other people');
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

test('a photo, an answer and a new mill are there again too, and the sample itself is not kept', async () => {
  const { all } = await openAt('2026-12-28T16:20'), report = all.notices.find((r) => r.kind === 'report' && !r.done_at);
  await demo.answer('notices', { method: 'PATCH', query: { id: report.id }, body: { reply: 'Baik' } });
  const { id } = await demo.answer('mills', { method: 'POST', body: { org_id: 'giling-demo', name: 'Garut', capacity_t_day: 5 } });
  const next = await openAt('2026-12-29T09:00', { fresh: false }), again = next.all.notices.find((r) => r.id === report.id);
  assert.deepEqual([again.reply, next.all.mills.find((m) => m.id === id).name], ['Baik', 'Garut']);
  assert.ok(kept.get('giling:demo').length < 2000);
});

test('no step of the sample comes before the record it changes, in a whole year of days', () => {
  for (let d = 0; d < 365; d += 1) {
    const now = Date.parse('2027-01-01T00:00:00+07:00') + d * 86400000 + ((d * 7919) % 1440) * 60000, known = new Set(['org', 'mill', 'machine']);
    let last = 0;
    for (const { id, change } of sampleSteps({ orgId: 'org', millId: 'mill', now, days: 60, facts: MILLS[d % 3], lang: 'en', newId: () => `n${++last}`, hasStaff: true }, [{ id: 'machine', name: 'Pemutih' }])) {
      assert.ok(!change || known.has(id));
      known.add(id);
    }
  }
});
