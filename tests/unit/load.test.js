// Loading a company: everything the first time, only the changes after that, long lists in pages. The server here is a pretend one.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/ts-hooks.js';

const { answerWith } = await import('../../src/lib/api.ts');
const { loadOrg, sameData } = await import('../../src/lib/load.ts');

const ORG = 'org-1';
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
const row = (id, days = 1, more = {}) => ({ id, created_at: ago(days), updated_at: ago(days), ...more });
/** An answer of GET /api/sync with nothing in it. */
const answer = (lists = {}) => ({
  mills: [{ id: 'm1' }], machines: [], farmers: [], buyers: [], members: [], people: [], tax: null, stock: [], advBal: [], adj: [],
  gate: [], buys: [], runs: [], sales: [], cash: [], expenses: [], advances: [], orders: [], permits: [], notices: [], files: [], sold: [], firstYear: 2026,
  owedBuys: [], owedSales: [], orderStatus: [], turnover: [], activity: [], more: {}, ...lists,
});
let asked, answers;
beforeEach(() => {
  asked = []; answers = [];
  answerWith(async (path, { query }) => { assert.equal(path, 'sync'); asked.push(query); return structuredClone(answers.shift()); });
});
const ids = (list) => list.map((r) => r.id).sort();

test('the first time everything comes down', async () => {
  answers = [answer({ buys: [row('b1')], sales: [row('s1')] })];
  const data = await loadOrg(ORG);
  assert.deepEqual(asked, [{ org: ORG, since: undefined }]);
  assert.deepEqual([ids(data.buys), ids(data.sales), data.orgId, data.fullAt === data.at], [['b1'], ['s1'], ORG, true]);
  assert.equal('more' in data, false);
});

test('after that only the changes: new rows come in, changed ones are replaced, deleted ones go', async () => {
  answers = [answer({ buys: [row('b1', 5), row('b2', 4)], sales: [row('s1', 3)] })];
  const first = await loadOrg(ORG);
  answers = [answer({ buys: [row('b2', 4, { updated_at: ago(0), deleted_at: ago(0) }), row('b3', 0)], sales: [row('s1', 3, { updated_at: ago(0), paid: true })], owedBuys: null, owedSales: null })];
  const second = await loadOrg(ORG, first);
  assert.deepEqual(JSON.parse(asked[1].since), { buys: Date.parse(first.buys[1].updated_at), sales: Date.parse(first.sales[0].updated_at) });
  assert.deepEqual(ids(second.buys), ['b1', 'b3']);
  assert.equal(second.sales[0].paid, true);
  assert.equal(second.fullAt, first.fullAt, 'the time of the last full download stays');
});

test('nothing new: the same records, so the screen is not drawn again', async () => {
  answers = [answer({ buys: [row('b1')], orderStatus: [{ order_id: 'o1' }], turnover: [{ month: '2026-12' }], sold: [{ farmer_id: 'f1' }] })];
  const first = await loadOrg(ORG);
  answers = [answer({ owedBuys: null, owedSales: null, orderStatus: null, turnover: null, sold: null })];
  const second = await loadOrg(ORG, first);
  assert.equal(sameData(first, second), true);
  assert.equal(sameData(first, { ...second, buys: [] }), false);
});

test('an old debt stays on the phone until it is paid', async () => {
  answers = [answer({ owedBuys: [row('old', 200)] })];
  const first = await loadOrg(ORG);
  answers = [answer({ owedBuys: null, owedSales: null, buys: [row('new', 0, { paid: false })] })];
  const second = await loadOrg(ORG, first);
  assert.deepEqual(ids(second.owedBuys), ['new', 'old']);
  answers = [answer({ owedBuys: null, owedSales: null, buys: [row('old', 200, { updated_at: ago(0), paid: true })] })];
  assert.deepEqual(ids((await loadOrg(ORG, second)).owedBuys), ['new']);
});

test('long lists come in pages until everything is there', async () => {
  answers = [
    answer({ buys: [row('b1')], sales: [row('s1')], more: { buys: 'b1', sales: 's1' } }),
    answer({ buys: [row('b2')], sales: [row('s2')], more: { buys: 'b2' } }),
    answer({ buys: [row('b3')] }),
  ];
  const data = await loadOrg(ORG);
  assert.deepEqual([ids(data.buys), ids(data.sales)], [['b1', 'b2', 'b3'], ['s1', 's2']]);
  assert.deepEqual(asked.map((q) => q.more && JSON.parse(q.more)), [undefined, { buys: 'b1', sales: 's1' }, { buys: 'b2' }]);
});

test('when a mill comes or goes, everything is downloaded again', async () => {
  answers = [answer({ buys: [row('b1', 5)] })];
  const first = await loadOrg(ORG);
  const mills = [{ id: 'm1' }, { id: 'm2' }];
  answers = [answer({ mills }), answer({ mills, buys: [row('b1', 5), row('of-m2', 30)] })];
  const second = await loadOrg(ORG, first);
  assert.equal(asked.length, 3);
  assert.equal(asked[2].since, undefined);
  assert.deepEqual(ids(second.buys), ['b1', 'of-m2']);
});

test('an old copy, or a copy of another company, is not built upon', async () => {
  answers = [answer({ buys: [row('b1')] }), answer(), answer()];
  const first = await loadOrg(ORG);
  await loadOrg('org-2', first);
  await loadOrg(ORG, { ...first, fullAt: Date.now() - 16 * 60000 });
  assert.deepEqual(asked.map((q) => q.since), [undefined, undefined, undefined]);
});
