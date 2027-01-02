// The app's own API, used the normal way, against the running app (see login.test.js for what it needs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { changes, company, jpeg, sampleOf, samples, sql, staff, today, uuid, finish } from './api-help.js';

let c;
before(async () => { c = await company('Maju'); });
after(finish);

/** The newest change times the browser would send. */
const newest = (data) => Object.fromEntries(['buys', 'sales', 'runs', 'gate', 'expenses', 'advances', 'orders', 'cash', 'permits', 'notices', 'files', 'sheets', 'tollTerms', 'tollLots', 'tollRuns', 'tollOuts', 'tollFees', 'drying', 'plantings', 'debts', 'imports']
  .filter((k) => data[k].length).map((k) => [k, Math.max(...data[k].map((r) => Date.parse(r.updated_at)))]).concat([['activity', data.activity[0]?.id ?? 0]]));
const save = async (feature, row) => {
  const { status, data } = await c.owner.post(`/api/${feature}`, { id: uuid(), ...row });
  assert.equal(status, 200, `${feature}: ${JSON.stringify(data)}`);
  return data;
};

test('who am I, and my company', async () => {
  const { data, headers } = await c.owner.get('/api/me');
  assert.deepEqual(data, { user: { id: c.owner.id, email: c.owner.email }, orgs: [{ id: c.org, name: 'PB Maju' }], mine: [{ org_id: c.org, mill_id: null, role: 'owner', email: c.owner.email }] });
  assert.equal(headers.get('cache-control'), 'no-store');
});

test('every feature: add one, send it again, change it', async () => {
  for (const feature of Object.keys(samples(c))) {
    const row = await sampleOf(c, feature), id = uuid(), first = await c.owner.post(`/api/${feature}`, { id, ...row });
    assert.equal(first.status, 200, `${feature}: ${JSON.stringify(first.data)}`);
    assert.equal(first.data.id, id);
    assert.equal(first.data.created_by, c.owner.id);
    const again = await c.owner.post(`/api/${feature}`, { id, ...row });
    assert.deepEqual(again.data, first.data, `${feature}: the same id is saved once`);
    if (!changes[feature]) continue;
    const change = await c.owner.patch(`/api/${feature}?id=${id}`, changes[feature]());
    assert.equal(change.status, 200, `${feature}: ${JSON.stringify(change.data)}`);
  }
  // Eight times at the same moment.
  const row = { id: uuid(), ...samples(c).expenses }, all = await Promise.all(Array(8).fill(0).map(() => c.owner.post('/api/expenses', row)));
  assert.deepEqual(all.map((a) => [a.status, a.data.id]), Array(8).fill([200, row.id]));
  assert.equal((await sql('select 1 from public.expenses where id = $1', [row.id])).length, 1);
  // A repayment sent twice (the first answer got lost) is not refused as "more than is owed".
  await save('advances', { ...samples(c).advances, amount_rp: 100000 });
  const back = { id: uuid(), mill_id: c.mill, farmer_id: c.farmer, kind: 'repay', amount_rp: 100000, given_on: today() };
  assert.equal((await c.owner.post('/api/advances', back)).status, 200);
  assert.equal((await c.owner.post('/api/advances', back)).status, 200);
});

test('a list is saved completely or not at all', async () => {
  const row = samples(c).expenses, before = (await c.owner.sync(c.org)).data.expenses.length;
  const ok = await c.owner.post('/api/expenses', [{ ...row, note: 'a' }, { ...row, note: 'b' }]);
  assert.deepEqual(ok.data.map((r) => r.note), ['a', 'b']);
  assert.equal((await c.owner.post('/api/expenses', [{ ...row, note: 'c' }, { ...row, amount_rp: -5 }])).status, 400);
  assert.equal((await c.owner.sync(c.org)).data.expenses.length, before + 2);
});

test('staff: add, see their own mill, remove', async () => {
  const clerk = await staff(c, 'clerk');
  assert.deepEqual((await clerk.get('/api/me')).data.mine.map((m) => [m.role, m.mill_id]), [['clerk', c.mill]]);
  const seen = (await clerk.sync(c.org)).data;
  assert.deepEqual([seen.sales, seen.expenses, seen.activity, seen.tax, seen.turnover], [[], [], [], null, []]);
  assert.equal((await c.owner.post('/api/team', { org_id: c.org, email: clerk.email, role: 'clerk', mill_id: c.mill })).data.code, '23505');
  assert.equal((await c.owner.del(`/api/team?id=${clerk.job}`)).status, 200);
  assert.deepEqual((await clerk.get('/api/me')).data.orgs, []);
  assert.deepEqual((await clerk.sync(c.org)).data.mills, []);
});

test('tax details', async () => {
  const { status, data } = await c.owner.patch(`/api/tax?org=${c.org}`, { entity: 'pt', regime: 'normal', registered_on: '2020-05-01', prior_turnover_rp: 900000000, pph21_monthly: 6200000 });
  assert.deepEqual([status, data.entity, data.registered_on, data.prior_turnover_rp], [200, 'pt', '2020-05-01', 900000000]);
  assert.ok(Date.now() - Date.parse(data.updated_at) < 60000);
});

test('sync: everything first, then only what changed', async () => {
  await save('purchases', samples(c).purchases);
  const sale = await save('sales', samples(c).sales), order = await save('orders', samples(c).orders);
  await save('toll-runs', samples(c)['toll-runs']);
  const full = (await c.owner.sync(c.org)).data;
  assert.deepEqual(Object.keys(full).sort(), ['activity', 'adj', 'advBal', 'advances', 'buyers', 'buys', 'cash', 'debts', 'devices', 'drying', 'expenses', 'farmers', 'files', 'firstYear', 'gate', 'imports', 'machines', 'members', 'mills', 'more', 'notices', 'orderStatus', 'orders', 'owedBuys', 'owedSales', 'people', 'permits', 'plantings', 'riceToday', 'runs', 'sales', 'sheets', 'sold', 'stock', 'tax',
    'tollFees', 'tollLots', 'tollOuts', 'tollOwners', 'tollRuns', 'tollTerms', 'turnover']);
  const row = full.sales.find((r) => r.id === sale.id);
  assert.deepEqual([row.kg, row.total_rp, row.paid], [100, 1290000, false], 'numbers are numbers');
  assert.match(row.created_at, /^\d{4}-\d\d-\d\dT[\d:.]+\+00:00$/);
  assert.ok(full.owedSales.some((r) => r.id === sale.id));
  assert.ok(full.orderStatus.some((s) => s.order_id === order.id && s.delivered_kg === 0));
  assert.equal(full.people[0].email, c.owner.email);
  assert.deepEqual(full.more, {});

  await new Promise((r) => setTimeout(r, 5));
  let since = newest(full);
  const quiet = (await c.owner.sync(c.org, since)).data;
  assert.deepEqual([quiet.orderStatus, quiet.turnover, quiet.sold, quiet.owedBuys, quiet.owedSales, quiet.activity], [null, null, null, null, null, []]);
  assert.equal(quiet.mills.length, full.mills.length);

  await c.owner.patch(`/api/sales?id=${sale.id}`, { deleted_at: new Date().toISOString() });
  const next = (await c.owner.sync(c.org, since)).data;
  assert.ok(next.sales.find((r) => r.id === sale.id).deleted_at, 'hidden records come too, so the browser drops them');
  assert.ok(Array.isArray(next.orderStatus) && Array.isArray(next.turnover));
  assert.deepEqual(next.activity.map((a) => [a.table_name, a.changed]), [['sales', ['deleted_at']]]);
  assert.equal(next.activity[0].email, c.owner.email);
  assert.ok(!(await c.owner.sync(c.org)).data.sales.some((r) => r.id === sale.id));
  // Nothing of one kind yet: that kind comes in full, with what is owed.
  delete since.buys;
  assert.ok((await c.owner.sync(c.org, since)).data.owedBuys.length);
});

test('sync: big lists come in pages', async () => {
  const big = await company('Besar');
  await sql(`insert into public.gate_visits (mill_id, plate, arrived_at) select $1, 'E ' || n, now() from generate_series(1, 6500) n`, [big.mill]);
  let { data } = await big.owner.sync(big.org);
  const ids = data.gate.map((g) => g.id);
  assert.equal(ids.length, 3000);
  for (let page = 1; data.more.gate; page++) {
    assert.equal(data.more.gate, data.gate.at(-1).id);
    data = (await big.owner.sync(big.org, undefined, data.more)).data;
    assert.deepEqual(Object.keys(data), ['gate', 'more']);
    ids.push(...data.gate.map((g) => g.id));
    assert.ok(page < 5);
  }
  assert.equal(new Set(ids).size, 6500);
  const changed = (await big.owner.sync(big.org, { gate: Date.now() - 1000 })).data;
  assert.equal(changed.gate.length, 3000);
  assert.equal((await big.owner.sync(big.org, { gate: Date.now() - 1000 }, changed.more)).data.gate.length, 3000);
});

test('backup: every record, hidden ones too, only for the owner', async () => {
  const { status, data } = await c.owner.get(`/api/backup?org=${c.org}`);
  assert.equal(status, 200);
  assert.equal(Object.keys(data).length, 31);
  assert.ok(data.sales.some((r) => r.deleted_at));
  assert.equal(data.organizations[0].id, c.org);
  assert.equal((await (await staff(c, 'manager')).get(`/api/backup?org=${c.org}`)).status, 403);
});

test('a photo of the scale goes with its purchase', async () => {
  await c.owner.patch(`/api/mills?id=${c.mill}`, { need_photo: true });
  const id = uuid(), photo = `${c.mill}/${id}.jpg`, row = { id, ...samples(c).purchases };
  assert.equal((await c.owner.post('/api/purchases', row)).data.hint, 'need_photo');
  assert.equal((await c.owner.post('/api/purchases', { ...row, photo })).data.hint, 'no_photo');
  const picture = jpeg(400000), put = () => c.owner.ask('PUT', `/api/photos/${photo}`, picture, { 'content-type': 'image/jpeg' });
  assert.equal((await put()).status, 200);
  assert.equal((await put()).status, 200, 'already there is fine');
  const got = await c.owner.get(`/api/photos/${photo}`);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.ok(picture.equals(got.data));
  assert.equal((await c.owner.post('/api/purchases', { ...row, photo })).data.photo, photo);
  await c.owner.patch(`/api/mills?id=${c.mill}`, { need_photo: false });
});

test('the approval limit works through the API', async () => {
  const manager = await staff(c, 'manager');
  await c.owner.patch(`/api/mills?id=${c.mill}`, { approve_over_rp: 1000000 });
  const id = uuid(), waiting = await manager.post('/api/expenses', { id, ...samples(c).expenses });
  assert.equal(waiting.data.approved_at, null);
  assert.equal((await manager.patch(`/api/expenses?id=${id}`, { approved_at: new Date().toISOString() })).status, 403);
  assert.equal((await c.owner.patch(`/api/expenses?id=${id}`, { approved_at: new Date().toISOString() })).data.approved_by, c.owner.id);
  const buy = (await manager.post('/api/purchases', samples(c).purchases)).data;
  const pay = await manager.patch(`/api/purchases?id=${buy.id}`, { paid: true });
  assert.deepEqual([pay.status, pay.data.code, pay.data.hint], [403, '42501', 'needs_ok']);
  await c.owner.patch(`/api/purchases?id=${buy.id}`, { pay_ok_at: new Date().toISOString() });
  assert.equal((await manager.patch(`/api/purchases?id=${buy.id}`, { paid: true })).data.paid, true);
  await c.owner.patch(`/api/mills?id=${c.mill}`, { approve_over_rp: null });
});
