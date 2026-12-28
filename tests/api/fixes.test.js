// Cash or transfer, and putting a wrong record right, through the API of the running app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { company, samples, staff, uuid, finish } from './api-help.js';

let c, manager, clerk;
before(async () => { c = await company('Benar'); [manager, clerk] = [await staff(c, 'manager'), await staff(c, 'clerk')]; });
after(finish);
const purchase = (more) => ({ id: uuid(), ...samples(c).purchases, ...more });

test('the right record takes the place of the wrong one, also when it is sent twice', async () => {
  const wrong = (await c.owner.post('/api/purchases', purchase({ gross_kg: 5000 }))).data;
  const right = purchase({ gross_kg: 500, replaces: wrong.id });
  const saved = await manager.post('/api/purchases', right);
  assert.deepEqual([saved.status < 300, saved.data.replaces, saved.data.created_at], [true, wrong.id, wrong.created_at]);
  const again = await manager.post('/api/purchases', right); // the phone lost its signal before the answer came
  assert.equal(again.data.id, right.id);
  const { buys, stock, activity } = (await c.owner.sync(c.org)).data;
  assert.deepEqual([wrong.id, right.id].map((id) => buys.some((r) => r.id === id)), [false, true]);
  assert.equal(Number(stock.find((r) => r.item === 'paddy').kg), 450, '500 kg less the deduction');
  assert.ok(activity.some((a) => a.row_id === wrong.id && a.changed?.includes('deleted_at')), 'the owner sees it in the list of changes');
  assert.equal((await manager.post('/api/purchases', { ...right, id: uuid() })).status, 400, 'only one record can replace another');
  assert.equal((await clerk.post('/api/purchases', purchase({ replaces: right.id }))).status, 403);
});

test('a payment says whether it was cash or a transfer', async () => {
  const { id } = (await c.owner.post('/api/sales', { id: uuid(), ...samples(c).sales })).data;
  assert.equal((await manager.patch(`/api/sales?id=${id}`, { paid: true, paid_how: 'transfer' })).data.paid_how, 'transfer');
  assert.equal((await manager.post('/api/expenses', { id: uuid(), ...samples(c).expenses, how: 'transfer' })).data.how, 'transfer');
  assert.equal((await manager.post('/api/expenses', { id: uuid(), ...samples(c).expenses, how: 'giro' })).status, 400);
  assert.equal((await manager.patch(`/api/sales?id=${id}`, { replaces: uuid() })).status, 400, 'the link is only made when a record is saved');
});
