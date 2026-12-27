// Attacks on what may be taken back: the owner's yes and no to a payment, a delete, and a record that was typed wrongly.
// And the stock, which is the same for everyone who may see it. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, buyer, newFarmer, paddy, sale;
before(async () => {
  cast = await twoCompanies('k');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, buyer, newFarmer, paddy, sale } = cast);
});
after(() => cast?.finish());

const one = async (query) => ok(await query.select().single());
const change = (who, table, id, values) => who.from(table).update(values).eq('id', id).select().single();
const hide = (who, table, id) => change(who, table, id, { deleted_at: now() });
const bringBack = (who, table, id) => change(who, table, id, { deleted_at: null });
const setLimit = (rp) => one(owner.from('organizations').update({ approve_over_rp: rp }).eq('id', org));
const spend = (who, extra = {}) => who.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 900000, ...extra });

test('the stock is the same for everyone who may see it, and closed to everyone else', async () => {
  await one(paddy(clerk, { gross_kg: 5000 }));
  await one(operator.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 3000, rice_kg: 1900, bran_kg: 300 }));
  await one(sale(owner, { kg: 700 }));
  const stock = async (who, at = mill) => Object.fromEntries(ok(await who.from('mill_stock').select().eq('mill_id', at.id)).map((r) => [r.item, Number(r.kg)]));
  const right = { paddy: 2000, rice: 1200, broken: 0, bran: 300, husk: 0 };
  for (const who of [owner, manager, operator, accountant, viewer]) assert.deepEqual(await stock(who), right);
  for (const who of [clerk, rival]) assert.deepEqual(await stock(who), {}, 'the stock of someone who may not see it');
  denied(await operator.from('paddy_purchases').select().eq('mill_id', mill.id), 'the operator reads what was paid for paddy');
});

test('the owner\'s yes can be taken back at once, but not once it was used', async () => {
  await setLimit(500000);
  try {
    const r = await one(paddy(clerk, { gross_kg: 100 })); // Rp700.000
    ok(await change(owner, 'paddy_purchases', r.id, { pay_ok_at: now() }));
    refused(await change(manager, 'paddy_purchases', r.id, { pay_ok_at: null }), 'the manager took back the owner\'s yes', '42501');
    const back = ok(await change(owner, 'paddy_purchases', r.id, { pay_ok_at: null }));
    assert.deepEqual([back.pay_ok_at, back.pay_ok_by], [null, null]);
    refused(await change(manager, 'paddy_purchases', r.id, { paid: true }), 'paid on a yes that was taken back', '42501');
    ok(await change(owner, 'paddy_purchases', r.id, { pay_ok_at: now() }));
    ok(await change(manager, 'paddy_purchases', r.id, { paid: true }));
    refused(await change(owner, 'paddy_purchases', r.id, { pay_ok_at: null }), 'a yes taken back after it was paid');

    const e = await one(spend(manager));
    ok(await change(owner, 'expenses', e.id, { approved_at: now() }));
    refused(await change(manager, 'expenses', e.id, { approved_at: null }), 'the manager took back a yes', '42501');
    ok(await change(owner, 'expenses', e.id, { approved_at: null }));
    ok(await change(owner, 'expenses', e.id, { approved_at: now() }));
    await one(owner.from('cash_counts').insert({ mill_id: mill.id, counted_rp: 0 }));
    refused(await change(owner, 'expenses', e.id, { approved_at: null }), 'a yes taken back after the cash was counted with it');

    const f = await newFarmer('Pak Balik'), a = await one(manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 800000 }));
    ok(await change(owner, 'advances', a.id, { approved_at: now() }));
    await one(paddy(clerk, { farmer_id: f.id, gross_kg: 10, advance_rp: 50000 }));
    refused(await change(owner, 'advances', a.id, { approved_at: null }), 'an advance taken back that was already partly paid back');
    refused(await change(owner, 'advances', (await one(owner.from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 5 }))).id, { approved_at: null }), 'a repayment unmade');
    const late = await admin.sql(`select public.stamp_yes(true, now() - interval '6 minutes', null, false, '${mill.id}')`);
    refused(late, 'a yes of six minutes ago taken back');
  } finally { await setLimit(null); }
});

test('the owner says no to a payment: nobody pays it, also not the owner by accident, until the owner says yes', async () => {
  await setLimit(500000);
  const r = await one(paddy(clerk, { gross_kg: 100, pay_no_why: 'dari saya sendiri' }));
  assert.equal(r.pay_no_why, null, 'a purchase that is refused from the start');
  for (const [who, name] of [[manager, 'manager'], [clerk, 'clerk'], [accountant, 'accountant'], [rival, 'rival']]) denied(await who.from('paddy_purchases').update({ pay_no_why: 'jangan' }).eq('id', r.id).select(), `${name} refused a payment`);
  refused(await change(owner, 'paddy_purchases', r.id, { pay_no_why: ' ' }), 'no reason');
  const no = ok(await change(owner, 'paddy_purchases', r.id, { pay_no_why: 'Timbang ulang dulu' }));
  assert.equal(no.pay_no_by, owner.id);
  assert.equal(ok(await clerk.from('paddy_purchases').select().eq('id', r.id).single()).pay_no_why, 'Timbang ulang dulu', 'the clerk cannot see why');
  await setLimit(null); // no limit any more, but the no stands
  refused(await change(manager, 'paddy_purchases', r.id, { paid: true }), 'the manager paid what the owner refused', '42501');
  refused(await manager.from('payments').insert({ mill_id: mill.id, purchase_id: r.id, amount_rp: 5 }), 'a part of what the owner refused', '42501');
  refused(await change(owner, 'paddy_purchases', r.id, { paid: true }), 'the owner paid what they refused', '42501');
  refused(await owner.from('payments').insert({ mill_id: mill.id, purchase_id: r.id, amount_rp: 5 }), 'the owner paid a part of it', '42501');
  refused(await change(manager, 'paddy_purchases', r.id, { pay_no_why: null }), 'the manager took the no away');
  const yes = ok(await change(owner, 'paddy_purchases', r.id, { pay_ok_at: now() }));
  assert.deepEqual([yes.pay_no_why, yes.pay_no_at, yes.pay_no_by], [null, null, null]);
  ok(await change(manager, 'paddy_purchases', r.id, { paid: true }));
  refused(await change(owner, 'paddy_purchases', r.id, { pay_no_why: 'terlambat' }), 'a no after it was paid');
});

test('a delete can be undone at once, only by who may delete, and never where sums went on from it', async () => {
  const records = [['paddy_purchases', paddy(owner)], ['sales', sale(owner)], ['expenses', spend(owner)], ['stock_adjustments', owner.from('stock_adjustments').insert({ mill_id: mill.id, item: 'rice', kg: 5 })]];
  for (const [table, query] of records) {
    const { id } = await one(query);
    ok(await hide(manager, table, id));
    for (const who of [clerk, operator, accountant, viewer, rival]) denied(await who.from(table).update({ deleted_at: null }).eq('id', id).select(), `${table} brought back by someone who may not`);
    assert.equal(ok(await bringBack(manager, table, id)).deleted_at, null);
  }
  const f = await newFarmer('Pak Undo');
  await one(owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 100000 }));
  const kept = await one(paddy(owner, { farmer_id: f.id, advance_rp: 40000 })), repaid = await one(owner.from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 100 }));
  const counted = await one(owner.from('cash_counts').insert({ mill_id: mill2.id, counted_rp: 5 }));
  for (const [table, r] of [['paddy_purchases', kept], ['advances', repaid], ['cash_counts', counted]]) {
    ok(await hide(owner, table, r.id));
    refused(await bringBack(owner, table, r.id), `${table} that later sums went on from`, 'P0001');
  }
});

test('a corrected record points at the wrong one, once, and only at a deleted one of the same mill', async () => {
  const wrong = await one(paddy(clerk, { gross_kg: 3971 })), fix = (extra = {}) => paddy(manager, { gross_kg: 3970, replaces: wrong.id, ...extra });
  refused(await fix(), 'a record that is still there replaced', 'P0001');
  ok(await hide(manager, 'paddy_purchases', wrong.id));
  refused(await fix({ mill_id: mill2.id }), 'a record of another mill replaced', 'P0001');
  refused(await fix({ replaces: crypto.randomUUID() }), 'nothing replaced', 'P0001');
  const right = await one(fix());
  refused(await fix(), 'one record replaced twice', '23505');
  refused(await bringBack(manager, 'paddy_purchases', wrong.id), 'the wrong record brought back next to the right one', 'P0001');
  refused(await change(owner, 'paddy_purchases', right.id, { replaces: null }), 'the link to the wrong record removed', 'P0001');
  const [log] = ok(await owner.from('activity').select().eq('row_id', wrong.id).eq('action', 'UPDATE'));
  assert.deepEqual([Number(log.fields.gross_kg), Number(log.fix.gross_kg)], [3971, 3970]);
  denied(await manager.from('activity').select(), 'the manager reads who changed what');
});
