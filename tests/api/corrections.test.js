// Correcting, taking back, refusing and looking back, through the API of the running app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { company, samples, staff, uuid, finish } from './api-help.js';

let c, manager, clerk;
before(async () => { c = await company('Benar'); [manager, clerk] = [await staff(c, 'manager'), await staff(c, 'clerk')]; });
after(finish);
const now = () => new Date().toISOString();
const hide = (who, feature, id, deleted_at = now()) => who.patch(`/api/${feature}?id=${id}`, { deleted_at });
const month = (who, list, when = now().slice(0, 7)) => who.get(`/api/history?${new URLSearchParams({ org: c.org, list, month: when })}`);

test('a wrong record is put away, and the right one says which it replaces', async () => {
  const wrong = (await c.owner.post('/api/purchases', { id: uuid(), ...samples(c).purchases, gross_kg: 5000 })).data;
  const right = { id: uuid(), ...samples(c).purchases, gross_kg: 500, replaces: wrong.id };
  assert.equal((await hide(c.owner, 'purchases', wrong.id)).status, 200);
  assert.equal((await c.owner.post('/api/purchases', right)).data.replaces, wrong.id);
  assert.equal((await c.owner.post('/api/purchases', { ...right, id: uuid() })).status >= 400, true, 'only one record can replace another');
  assert.equal((await hide(c.owner, 'purchases', wrong.id, null)).status, 400, 'the wrong one cannot come back beside the right one');
  const log = (await c.owner.sync(c.org)).data.activity.find((a) => a.row_id === wrong.id && a.changed?.includes('deleted_at'));
  assert.equal(Number(log.fix.gross_kg), 500, 'the log knows the new number');
  assert.equal(Number(log.fields.gross_kg), 5000);
});

// That it is refused after five minutes is in tests/db/attack-corrections.test.js.
test('a delete can be taken back straight away, by who may delete', async () => {
  const { id } = (await c.owner.post('/api/sales', { id: uuid(), ...samples(c).sales })).data;
  await hide(manager, 'sales', id);
  assert.notEqual((await hide(clerk, 'sales', id, null)).status, 200, 'not by the clerk');
  assert.equal((await hide(manager, 'sales', id, null)).data.deleted_at, null);
});

test('the owner says no to a payment, with the reason, and can still say yes later', async () => {
  await c.owner.patch(`/api/company?id=${c.org}`, { approve_over_rp: 1000 });
  const { id } = (await c.owner.post('/api/purchases', { id: uuid(), ...samples(c).purchases })).data, at = `/api/purchases?id=${id}`;
  assert.notEqual((await manager.patch(at, { pay_no_why: 'mahal' })).status, 200, 'only the owner decides');
  const no = (await c.owner.patch(at, { pay_no_why: 'Timbang ulang' })).data;
  assert.deepEqual([no.pay_no_why, no.pay_no_by, no.pay_ok_at], ['Timbang ulang', c.owner.id, null]);
  assert.equal((await manager.patch(at, { paid: true })).status, 403);
  assert.deepEqual(await c.owner.patch(at, { paid: true }).then(({ status, data }) => [status, data.hint]), [403, 'said_no'], 'also not by the owner, by accident');
  const yes = (await c.owner.patch(at, { pay_ok_at: now() })).data;
  assert.equal(yes.pay_no_why, null, 'a yes takes the no away');
  assert.equal((await c.owner.patch(at, { pay_ok_at: null })).data.pay_ok_at, null, 'a yes can be taken back straight away');
  await c.owner.patch(at, { pay_ok_at: now() });
  assert.equal((await manager.patch(at, { paid: true, paid_how: 'transfer' })).data.paid, true);
  assert.notEqual((await c.owner.patch(at, { pay_ok_at: null })).status, 200, 'not after it was used');
  await c.owner.patch(`/api/company?id=${c.org}`, { approve_over_rp: null });
});

test('any month can be looked at, by who may see it', async () => {
  for (const list of ['buys', 'runs', 'sales', 'expenses', 'activity']) {
    const { status, data } = await month(c.owner, list);
    assert.equal(status, 200, list);
    assert.ok(Array.isArray(data), list);
  }
  const { data } = await month(c.owner, 'buys');
  assert.ok(data.length > 0);
  assert.deepEqual((await month(c.owner, 'buys', '2024-01')).data, []);
  assert.equal((await month(c.owner, 'farmers')).status, 400);
  assert.equal((await month(c.owner, 'buys', '2024-13')).status, 400);
  assert.equal((await month(c.owner, 'constructor')).status, 400);
  const other = await company('Lain');
  const seen = await month(other.owner, 'buys');
  assert.ok(seen.status !== 200 || seen.data.length === 0, 'nothing of another company');
  assert.deepEqual((await month(clerk, 'activity')).data, [], 'the log is for the owner');
});
