// Attacks on paying: cash or transfer, paying in parts, the cash box, and the names of staff. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, paddy, sale;
before(async () => {
  cast = await twoCompanies('y');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, paddy, sale } = cast);
});
after(() => cast?.finish());

const one = async (query) => ok(await query.select().single());
const part = (who, extra) => who.from('payments').insert({ mill_id: mill.id, ...extra });
const count = (rp, at = mill) => one(owner.from('cash_counts').insert({ mill_id: at.id, counted_rp: rp }));
const pay = (who, table, id, extra = {}) => who.from(table).update({ paid: true, ...extra }).eq('id', id).select().single();

test('a bank transfer never touches the cash box; cash does', async () => {
  await count(1000000);
  const bought = await one(paddy(owner)), sold = await one(sale(owner)); // Rp70.000 out, Rp120.000 in
  assert.equal(bought.paid_how, null, 'not paid yet, so not paid in any way');
  assert.equal(ok(await pay(owner, 'paddy_purchases', bought.id, { paid_how: 'transfer' })).paid_how, 'transfer');
  assert.equal(ok(await pay(accountant, 'sales', sold.id, { paid_how: 'transfer' })).paid_how, 'transfer');
  ok(await owner.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 5000, how: 'transfer' }));
  ok(await owner.from('advances').insert({ org_id: org, mill_id: mill.id, farmer_id: cast.farmer.id, amount_rp: 9000, how: 'transfer' }));
  assert.equal(Number((await count(1000000)).expected_rp), 1000000, 'transfers counted as cash');

  const more = await one(paddy(owner, { paid: true })), sold2 = await one(sale(owner, { paid: true, paid_how: 'cash' }));
  assert.equal(more.paid_how, 'cash', 'cash unless it says otherwise');
  assert.equal(sold2.paid_how, 'cash');
  ok(await owner.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 5000 }));
  const c = await count(0);
  assert.equal(Number(c.expected_rp), 1000000 - 70000 + 120000 - 5000);
  assert.deepEqual([c.parts.sales, c.parts.paddy, c.parts.expenses, c.parts.advances], [120000, 70000, 5000, 0]);
});

test('how something was paid is fixed once it is paid, and gone when the payment is taken back', async () => {
  const r = await one(paddy(owner, { paid: true, paid_how: 'transfer' }));
  assert.equal(ok(await owner.from('paddy_purchases').update({ paid_how: 'cash' }).eq('id', r.id).select().single()).paid_how, 'transfer', 'changed afterwards');
  const back = ok(await owner.from('paddy_purchases').update({ paid: false }).eq('id', r.id).select().single());
  assert.deepEqual([back.paid, back.paid_how, back.paid_at], [false, null, null]);
  refused(await pay(owner, 'paddy_purchases', r.id, { paid_how: 'barter' }), 'an unknown way to pay');
  const e = await one(owner.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 5 }));
  refused(await owner.from('expenses').update({ how: 'transfer' }).eq('id', e.id).select(), 'an expense moved out of the cash box');
});

test('part payments: the box counts each part once, and the rest when it is paid', async () => {
  await count(500000, mill2);
  const r = await one(paddy(owner, { mill_id: mill2.id })); // Rp70.000
  const at2 = (who, amount_rp, extra = {}) => part(who, { mill_id: mill2.id, purchase_id: r.id, amount_rp, ...extra });
  await one(at2(manager, 20000));
  await one(at2(owner, 10000, { how: 'transfer' }));
  refused(await at2(owner, 40000), 'a part as big as what is left');
  refused(await at2(owner, 99999), 'more than what is left');
  refused(await at2(owner, 0), 'nothing');
  refused(await at2(owner, -5), 'less than nothing');
  assert.equal(Number((await count(480000, mill2)).expected_rp), 480000, 'the transfer stays out of the box');
  ok(await pay(manager, 'paddy_purchases', r.id));
  assert.equal(Number((await count(0, mill2)).expected_rp), 480000 - 40000, 'only what was still left');
  refused(await at2(owner, 5), 'a part of something that is paid');
});

test('part payments: only who may mark it paid, only at that mill, and never of a rival', async () => {
  const bought = await one(paddy(clerk)), sold = await one(sale(owner));
  for (const [who, name] of [[clerk, 'clerk'], [operator, 'operator'], [accountant, 'accountant'], [viewer, 'viewer'], [rival, 'rival']]) refused(await part(who, { purchase_id: bought.id, amount_rp: 5 }), `${name} paid a farmer`);
  for (const [who, name] of [[clerk, 'clerk'], [operator, 'operator'], [viewer, 'viewer'], [rival, 'rival']]) refused(await part(who, { sale_id: sold.id, amount_rp: 5 }), `${name} took money from a buyer`);
  const got = await one(part(accountant, { sale_id: sold.id, amount_rp: 50000 }));
  refused(await part(rival, { mill_id: cast.mill3.id, purchase_id: bought.id, amount_rp: 5 }), 'a payment of someone else\'s purchase');
  refused(await part(owner, { mill_id: mill2.id, purchase_id: bought.id, amount_rp: 5 }), 'a payment at another mill');
  refused(await part(owner, { amount_rp: 5 }), 'a payment of nothing');
  refused(await part(owner, { purchase_id: bought.id, sale_id: sold.id, amount_rp: 5 }), 'a payment of two things');
  denied(await clerk.from('payments').select(), 'the clerk reads payments');
  denied(await operator.from('payments').select(), 'the operator reads payments');
  denied(await rival.from('payments').select(), 'a rival reads payments');
  assert.equal(ok(await viewer.from('payments').select().eq('id', got.id)).length, 1);
  refused(await owner.from('payments').update({ amount_rp: 1 }).eq('id', got.id).select(), 'a payment rewritten');
  refused(await owner.from('payments').update({ how: 'transfer' }).eq('id', got.id).select(), 'a payment moved out of the box');
  denied(await accountant.from('payments').update({ deleted_at: now() }).eq('id', got.id).select(), 'the accountant removed a payment');
  const fake = await one(part(owner, { sale_id: sold.id, amount_rp: 5, created_by: rival.id, created_at: '2020-01-01' }));
  assert.equal(fake.created_by, owner.id);
  assert.ok(Date.parse(fake.created_at) > Date.now() - 60000, 'dated before the last count');
  refused(await owner.rpc('paid_in_parts', { p_record: sold.id }), 'internal sum callable');
});

test('a partly paid record cannot be deleted, and a part of a paid one cannot be taken back', async () => {
  const sold = await one(sale(owner)), got = await one(part(owner, { sale_id: sold.id, amount_rp: 20000 }));
  const hide = (table, id) => owner.from(table).update({ deleted_at: now() }).eq('id', id).select().single();
  refused(await hide('sales', sold.id), 'a partly paid sale deleted', 'P0001');
  ok(await pay(owner, 'sales', sold.id));
  refused(await hide('payments', got.id), 'a part of a paid sale taken back', 'P0001');
  ok(await owner.from('sales').update({ paid: false }).eq('id', sold.id).select().single());
  ok(await hide('payments', got.id));
  refused(await owner.from('payments').update({ deleted_at: null }).eq('id', got.id).select(), 'a removed payment brought back');
  ok(await hide('sales', sold.id));
  assert.equal(ok(await admin.from('audit_log').select().eq('row_id', got.id)).length, 2, 'both are written down');
});

test('above the owner\'s limit, paying in small parts does not get around the owner\'s yes', async () => {
  ok(await owner.from('organizations').update({ approve_over_rp: 50000 }).eq('id', org));
  const r = await one(paddy(clerk)); // Rp70.000
  refused(await part(manager, { purchase_id: r.id, amount_rp: 5 }), 'a part of a payment above the limit', '42501');
  ok(await owner.from('paddy_purchases').update({ pay_ok_at: now() }).eq('id', r.id).select().single());
  ok(await part(manager, { purchase_id: r.id, amount_rp: 5 }));
  ok(await owner.from('organizations').update({ approve_over_rp: null }).eq('id', org));
});

test('two phones paying the same purchase at once never pay more than it costs', async () => {
  const r = await one(paddy(owner)); // Rp70.000
  const tries = await Promise.all([1, 2, 3, 4, 5, 6].map(() => part(owner, { purchase_id: r.id, amount_rp: 30000 })));
  assert.equal(tries.filter((x) => !x.error).length, 2);
});

test('names: the owner names people, and can change nothing else on their job', async () => {
  const [job] = ok(await owner.from('memberships').select().eq('email', cast.mail('clerk')));
  assert.equal(ok(await owner.from('memberships').update({ name: 'Rini' }).eq('id', job.id).select('name').single()).name, 'Rini');
  for (const change of [{ role: 'owner' }, { email: cast.mail('rival') }, { mill_id: mill2.id }, { org_id: cast.org2 }]) refused(await owner.from('memberships').update(change).eq('id', job.id).select(), `${Object.keys(change)} of a job changed`, '42501');
  denied(await clerk.from('memberships').update({ name: 'Bos' }).eq('id', job.id).select(), 'the clerk renamed themselves');
  denied(await rival.from('memberships').update({ name: 'X' }).eq('id', job.id).select(), 'a rival renamed someone');
  refused(await owner.from('memberships').update({ name: 'a\u202eb' }).eq('id', job.id).select(), 'a name with hidden characters');
  refused(await owner.from('memberships').update({ name: '  ' }).eq('id', job.id).select(), 'an empty name');
  const people = ok(await manager.from('org_people').select().eq('org_id', org));
  assert.ok(people.some((p) => p.name === 'Rini' && p.user_id === clerk.id));
  assert.equal(people.length, new Set(people.map((p) => p.user_id)).size, 'one row for each person');
  denied(await clerk.from('org_people').select(), 'the clerk reads everyone\'s address');
});
