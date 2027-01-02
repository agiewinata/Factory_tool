// Attacks on cash or transfer, and on putting a wrong record right. Every attack must fail. And the stock: the same for everyone who may see it.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, newFarmer, newBuyer, paddy, sale;
before(async () => {
  cast = await twoCompanies('f');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, newFarmer, newBuyer, paddy, sale } = cast);
});
after(() => cast?.finish());

const one = async (query) => ok(await query.select().single());
const change = (who, table, id, values) => who.from(table).update(values).eq('id', id).select().single();
const read = async (table, id) => ok(await owner.from(table).select().eq('id', id).single());
const pause = () => new Promise((r) => setTimeout(r, 30));
const newMill = async (name) => one(owner.from('mills').insert({ org_id: org, name, capacity_t_day: 10 }));
const count = (at, counted_rp) => one(owner.from('cash_counts').insert({ mill_id: at.id, counted_rp }));

test('a bank transfer never goes through the cash box', async () => {
  const at = await newMill('Kas Transfer'), f = await newFarmer('Pak Transfer', at), buyer = await newBuyer('Toko Transfer', at), mill_id = at.id;
  await count(at, 1000000);
  await pause();
  for (const [how, x] of [['cash', 1], ['transfer', 1000]]) { // had the transfers counted, every sum would be a thousand times bigger
    await one(owner.from('sales').insert({ mill_id, buyer_id: buyer.id, kg: x, price_per_kg: 50, paid: true, paid_how: how }));
    const p = await one(owner.from('paddy_purchases').insert({ mill_id, farmer_id: f.id, gross_kg: x, moisture_pct: 20, price_per_kg: 40 }));
    assert.equal(ok(await change(manager, 'paddy_purchases', p.id, { paid: true, paid_how: how })).paid_how, how);
    await one(accountant.from('expenses').insert({ mill_id, kind: 'diesel', amount_rp: 30 * x, how }));
    await one(owner.from('advances').insert({ farmer_id: f.id, mill_id, amount_rp: 20 * x, how }));
    await one(owner.from('advances').insert({ farmer_id: f.id, mill_id, kind: 'repay', amount_rp: 10 * x, how }));
  }
  const { parts, expected_rp } = await count(at, 1);
  assert.deepEqual(parts, { opening: 1000000, sales: 50, repaid: 10, paddy: 40, expenses: 30, advances: 20, toll: 0, oldIn: 0, oldOut: 0 });
  assert.equal(Number(expected_rp), 999970);
});

test('how it was paid is cash unless said otherwise, only stands on what is paid, and cannot be changed later', async () => {
  const plain = await one(paddy(manager, { paid: true })), open = await one(paddy(clerk, { paid_how: 'transfer' }));
  assert.deepEqual([plain.paid_how, open.paid_how], ['cash', null]);
  assert.equal(ok(await change(manager, 'paddy_purchases', plain.id, { paid_how: 'transfer' })).paid_how, 'cash', 'cash that became a transfer afterwards leaves the box looking right');
  assert.equal(ok(await change(manager, 'paddy_purchases', open.id, { paid: true, paid_how: 'transfer' })).paid_how, 'transfer');
  refused(await sale(owner, { paid: true, paid_how: 'giro' }), 'a way of paying that does not exist', '23514');
  const spent = await one(accountant.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 5 }));
  assert.equal(spent.how, 'cash');
  refused(await change(owner, 'expenses', spent.id, { how: 'transfer' }), 'an expense that became a transfer afterwards', 'P0001');
});

test('the right record takes the place of the wrong one in one step, at the same time and still paid', async () => {
  const f = await newFarmer('Pak Salah');
  await one(owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 100000 }));
  const old = new Date(Date.now() - 20 * 864e5).toISOString();
  const wrong = await one(paddy(owner, { farmer_id: f.id, gross_kg: 100, price_per_kg: 75000, advance_rp: 100000, created_at: old, paid: true, paid_how: 'transfer' }));
  await pause();
  const right = await one(paddy(manager, { farmer_id: f.id, gross_kg: 100, price_per_kg: 7500, advance_rp: 100000, replaces: wrong.id, paid: true, paid_how: 'transfer', created_at: now() }));
  assert.ok((await read('paddy_purchases', wrong.id)).deleted_at, 'the wrong one is put away');
  assert.deepEqual([right.created_at, right.paid_at, right.paid_how].map(String), [wrong.created_at, wrong.paid_at, 'transfer'].map(String));
  assert.equal(Number(right.advance_rp), 100000, 'the advance is free again before the right one takes it off');
  const runs = operator.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 30, rice_kg: 20 }), milled = await one(runs);
  assert.equal(Number((await one(manager.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 30, rice_kg: 19, replaces: milled.id }))).rice_kg), 19);
  const sold = await one(sale(owner)), fixed = await one(sale(manager, { kg: 9, replaces: sold.id }));
  assert.equal(fixed.paid, false);
  const log = ok(await owner.from('activity').select().eq('row_id', wrong.id).eq('action', 'UPDATE'));
  assert.ok(log.some((a) => a.changed.includes('deleted_at') && a.user_id === manager.id), 'the owner can see who did it');
});

test('money that was paid before the last count is not taken out of the box again when the record is put right', async () => {
  const at = await newMill('Kas Benar'), f = await newFarmer('Pak Kas Benar', at);
  const buy = (extra) => owner.from('paddy_purchases').insert({ mill_id: at.id, farmer_id: f.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000, paid: true, paid_how: 'cash', ...extra });
  const before = await one(buy());
  await pause();
  await count(at, 5000000);
  await pause();
  const later = await one(buy({ price_per_kg: 8000 }));
  await one(buy({ price_per_kg: 6000, replaces: before.id }));
  await one(buy({ price_per_kg: 7500, replaces: later.id }));
  assert.deepEqual((await count(at, 1)).parts.paddy, 750000, 'only the one that was paid after the count, with its right price');
});

test('a wrong record is replaced once, at its own mill, by the owner or a manager only', async () => {
  const wrong = await one(paddy(clerk)), fix = (who, extra = {}) => paddy(who, { gross_kg: 9, replaces: wrong.id, ...extra });
  refused(await fix(clerk), 'the clerk put a record right', '42501');
  for (const [who, name] of [[operator, 'operator'], [accountant, 'accountant'], [viewer, 'viewer'], [rival, 'rival']]) refused(await fix(who), `the ${name} put a record right`);
  refused(await fix(manager, { mill_id: mill2.id }), 'a record of another mill', 'P0001');
  refused(await fix(manager, { replaces: crypto.randomUUID() }), 'a record that does not exist', 'P0001');
  refused(await fix(manager, { gross_kg: 0 }), 'a right record that is wrong itself');
  assert.equal((await read('paddy_purchases', wrong.id)).deleted_at, null, 'the wrong one stays as long as there is no right one');
  const right = await one(fix(manager));
  refused(await fix(manager), 'one record replaced twice', 'P0001');
  refused(await change(owner, 'paddy_purchases', right.id, { replaces: null }), 'the link to the wrong record removed', 'P0001');
  refused(await change(manager, 'paddy_purchases', wrong.id, { deleted_at: null }), 'the wrong record brought back next to the right one', 'P0001');
  denied(await manager.from('activity').select(), 'the manager reads who changed what');
});

test('putting a record right is no way around the owner\'s limit', async () => {
  ok(await owner.from('mills').update({ approve_over_rp: 100000 }).eq('id', mill.id));
  try {
    const small = await one(paddy(manager, { paid: true })); // Rp70.000
    refused(await paddy(manager, { gross_kg: 1000, replaces: small.id, paid: true }), 'a small payment that became a big one', '42501');
    assert.equal((await read('paddy_purchases', small.id)).deleted_at, null);
    const big = await one(paddy(clerk, { gross_kg: 100 }));
    ok(await change(owner, 'paddy_purchases', big.id, { pay_ok_at: now() }));
    const bigger = await one(paddy(manager, { gross_kg: 1000, replaces: big.id, pay_ok_at: now() }));
    assert.equal(bigger.pay_ok_at, null, 'the owner said yes to the old amount, not to this one');
    refused(await change(manager, 'paddy_purchases', bigger.id, { paid: true }), 'paid without a new yes', '42501');
  } finally { ok(await owner.from('mills').update({ approve_over_rp: null }).eq('id', mill.id)); }
});

test('the stock is the same for everyone who may see it, and closed to everyone else', async () => {
  const at = await newMill('Stok Sama'), f = await newFarmer('Pak Stok', at), buyer = await newBuyer('Toko Stok', at), mill_id = at.id;
  await one(owner.from('paddy_purchases').insert({ mill_id, farmer_id: f.id, gross_kg: 5000, moisture_pct: 20, price_per_kg: 8000 }));
  await one(operator.from('milling_runs').insert({ mill_id, paddy_kg: 3000, rice_kg: 1700, bran_kg: 300 }));
  await one(owner.from('sales').insert({ mill_id, buyer_id: buyer.id, kg: 700, price_per_kg: 15000 }));
  const stock = async (who) => Object.fromEntries(ok(await who.from('mill_stock').select().eq('mill_id', mill_id)).map((r) => [r.item, Number(r.kg)]));
  for (const who of [owner, manager, operator, accountant, viewer]) assert.deepEqual(await stock(who), { paddy: 2000, rice: 1000, broken: 0, bran: 300, husk: 0 });
  for (const who of [clerk, rival]) assert.deepEqual(await stock(who), {}, 'the stock of someone who may not see it');
  denied(await operator.from('paddy_purchases').select().eq('mill_id', mill_id), 'the operator reads what was paid for paddy');
});
