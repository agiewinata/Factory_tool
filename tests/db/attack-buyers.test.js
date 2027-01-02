// The harvest calendar, how much a buyer may owe, old bills, and an import that can be taken back. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from './helpers/as-person.js';
import { day, denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, mill, mill2, mill3, farmer, sale;
before(async () => {
  cast = await twoCompanies('b');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, mill, mill2, mill3, farmer, sale } = cast);
});
after(() => cast?.finish());

const buyerWith = async (terms) => {
  const b = await cast.newBuyer('Toko Batas');
  return ok(await owner.from('buyers').update(terms).eq('id', b.id).select().single());
};

test('the harvest calendar is for the owner and the manager, and only the day and size of a harvest move', async () => {
  const plan = { mill_id: mill.id, farmer_id: farmer.id, area_ha: 1.5, planted_on: day(-90), harvest_on: day(15), expected_kg: 8000 };
  const p = ok(await manager.from('plantings').insert(plan).select().single());
  for (const who of [clerk, operator, accountant, viewer, rival]) { denied(await who.from('plantings').select(), 'where we buy next'); refused(await who.from('plantings').insert(plan), 'a planting from someone else', '42501'); }
  refused(await owner.from('plantings').insert({ ...plan, farmer_id: cast.farmer2.id }), 'a farmer of another company', 'P0001');
  refused(await owner.from('plantings').insert({ ...plan, harvest_on: day(-80) }), 'rice in ten days', '23514');
  refused(await manager.from('plantings').update({ area_ha: 9 }).eq('id', p.id), 'a bigger field', 'P0001');
  const moved = ok(await manager.from('plantings').update({ harvest_on: day(20), called_at: '2020-01-01' }).eq('id', p.id).select().single());
  assert.ok(moved.harvest_on === day(20) && Date.parse(moved.called_at) > Date.now() - 60000, 'called at a made-up time');
});

test('how much a buyer may owe is up to the owner', async () => {
  const b = await buyerWith({ limit_rp: 100_000, pay_days: 14 });
  refused(await manager.from('buyers').update({ limit_rp: 1e9 }).eq('id', b.id), 'a manager raises the limit', '42501');
  refused(await manager.from('buyers').update({ pay_days: null }).eq('id', b.id), 'a manager gives more time', '42501');
  refused(await manager.from('buyers').insert({ mill_id: mill.id, name: 'Toko Baru', limit_rp: 1 }), 'a buyer with a limit from a manager', '42501');
  const r = ok(await manager.from('buyers').update({ phone: '0812', reminded_at: '2020-01-01' }).eq('id', b.id).select().single());
  assert.ok(Date.parse(r.reminded_at) > Date.now() - 60000);
  denied(await accountant.from('buyers').update({ reminded_at: now() }).eq('id', b.id).select());
});

test('above the limit only the owner sells on credit; what already left with no signal is kept and marked', async () => {
  const b = await buyerWith({ limit_rp: 100_000, pay_days: 14 }), to = (who, kg, extra = {}) => sale(who, { buyer_id: b.id, kg, price_per_kg: 1000, ...extra });
  const first = ok(await to(manager, 60, { due_on: '2099-01-01', over_limit: true }).select().single());
  assert.deepEqual([first.due_on, first.over_limit], [day(14), false], 'the day to pay and the mark come from the database');
  const r = await to(manager, 50);
  refused(r, 'sold above the limit', '42501');
  assert.equal(r.error.hint, 'over_limit');
  const both = await Promise.all([to(manager, 40), to(manager, 40)]);
  assert.equal(both.filter((x) => x.error).length, 1, 'two at once slipped under the limit');
  ok(await to(manager, 500, { paid: true })); // paid straight away is no credit
  assert.equal(ok(await to(manager, 50, { created_at: new Date(Date.now() - 3600e3).toISOString() }).select().single()).over_limit, true);
  assert.equal(ok(await to(owner, 50).select().single()).over_limit, true);
  refused(await manager.from('sales').update({ over_limit: false }).eq('buyer_id', b.id), 'the mark taken off', 'P0001');
  refused(await manager.from('sales').update({ due_on: '2099-01-01' }).eq('buyer_id', b.id), 'more time afterwards', 'P0001');
  // a price that was typed wrongly can still be put right
  ok(await to(manager, 60, { price_per_kg: 1100, replaces: first.id }));
  const free = await cast.newBuyer('Toko Bebas'), open = ok(await sale(manager, { buyer_id: free.id, kg: 9999 }).select().single());
  assert.deepEqual([open.due_on, open.over_limit], [null, false], 'nothing was agreed with this one');
});

test('old bills: written down by the owner, paid once by who may take or give money, and they count for the limit', async () => {
  const b = await buyerWith({ limit_rp: 100_000 }), bill = (who, extra = {}) => who.from('debts').insert({ mill_id: mill.id, buyer_id: b.id, amount_rp: 90_000, ...extra });
  for (const who of [manager, clerk, operator, accountant, viewer, rival]) refused(await bill(who), 'an old bill made up by staff', '42501');
  refused(await bill(owner, { farmer_id: farmer.id }), 'a bill of two people', '23514');
  refused(await bill(owner, { buyer_id: cast.buyer2.id }), 'a buyer of another company', 'P0001');
  const d = ok(await bill(owner).select().single());
  refused(await sale(manager, { buyer_id: b.id, kg: 20, price_per_kg: 1000 }), 'the old bill does not count', '42501');
  refused(await accountant.from('debts').update({ deleted_at: now() }).eq('id', d.id), 'a bill that disappears', '42501');
  const paid = ok(await accountant.from('debts').update({ paid: true, paid_at: '2020-01-01' }).eq('id', d.id).select().single());
  assert.ok(paid.paid_how === 'cash' && Date.parse(paid.paid_at) > Date.now() - 60000);
  for (const who of [manager, accountant]) refused(await who.from('debts').update({ paid: false }).eq('id', d.id), 'a payment taken back', '42501');
  // to a farmer: not by the accountant, and above the mill's limit only by the owner
  ok(await owner.from('mills').update({ approve_over_rp: 50_000 }).eq('id', mill.id));
  const [small, big] = ok(await owner.from('debts').insert([40_000, 60_000].map((amount_rp) => ({ mill_id: mill.id, farmer_id: farmer.id, amount_rp }))).select());
  refused(await accountant.from('debts').update({ paid: true }).eq('id', small.id), 'the accountant pays a farmer', '42501');
  ok(await manager.from('debts').update({ paid: true }).eq('id', small.id));
  refused(await manager.from('debts').update({ paid: true }).eq('id', big.id), 'more than the manager may pay', '42501');
  ok(await owner.from('debts').update({ paid: true, paid_how: 'transfer' }).eq('id', big.id));
  ok(await owner.from('mills').update({ approve_over_rp: null }).eq('id', mill.id));
  denied(await clerk.from('debts').select());
  denied(await operator.from('debts').select());
});

/** A whole file in one step, the way POST /api/import saves it. */
const importFile = (who, at, { farmers = [], buyers = [], advances = [], debts = [], stock = [] }) => once(who.id, async (db) => {
  const add = async (table, rows) => { for (const r of rows) await db.query(`insert into public.${table} (${Object.keys(r)}) values (${Object.keys(r).map((_, i) => `$${i + 1}`)})`, Object.values(r)); };
  const import_id = crypto.randomUUID(), tag = (rows) => rows.map((r) => ({ mill_id: at.id, import_id, ...r }));
  await add('imports', [{ id: import_id, mill_id: at.id, name: 'lama.xlsx' }]);
  for (const [table, rows] of Object.entries({ farmers, buyers, advances, debts, stock_adjustments: stock })) await add(table, tag(rows));
  return import_id;
});

test('only the owner imports, and everything in it belongs to that import and mill', async () => {
  for (const who of [manager, clerk, operator, accountant, viewer, rival]) refused(await importFile(who, mill, {}), 'an import by someone else', '42501');
  const id = ok(await importFile(owner, mill, { farmers: [{ name: 'Pak Lama' }] }));
  refused(await owner.from('farmers').insert({ mill_id: mill.id, name: 'Pak Selundup', import_id: id }), 'slipped into an import that is over', 'P0001');
  refused(await owner.from('farmers').update({ import_id: id }).eq('id', farmer.id), 'an old farmer put into an import', 'P0001');
  refused(await importFile(owner, mill, { debts: [{ buyer_id: cast.buyer2.id, amount_rp: 5 }] }), 'a buyer of another company', 'P0001');
  refused(await importFile(owner, mill, { stock: [{ mill_id: mill2.id, item: 'rice', kg: 5 }] }), 'a row of another mill', 'P0001');
  denied(await rival.from('imports').select().eq('id', id));
});

test('an import is taken back in one step, except for what was used since', async () => {
  const [pNew, pUsed, bNew] = Array.from({ length: 3 }, () => crypto.randomUUID());
  const rice = async () => Number(ok(await owner.from('mill_stock').select().eq('mill_id', mill.id).eq('item', 'rice').maybeSingle())?.kg ?? 0), before = await rice();
  const id = ok(await importFile(owner, mill, {
    farmers: [{ id: pNew, name: 'Pak Satu' }, { id: pUsed, name: 'Pak Dua' }], buyers: [{ id: bNew, name: 'Toko Satu' }],
    advances: [{ farmer_id: pNew, amount_rp: 100, how: 'transfer' }, { farmer_id: pUsed, amount_rp: 100, how: 'transfer' }], debts: [{ buyer_id: bNew, amount_rp: 50 }], stock: [{ item: 'rice', kg: 1000 }],
  }));
  assert.equal(await rice(), before + 1000);
  ok(await cast.paddy(clerk, { farmer_id: pUsed, advance_rp: 60 }));
  refused(await manager.from('farmers').update({ import_id: null }).eq('id', pNew), 'a row taken out of its import', 'P0001');
  denied(await manager.from('imports').update({ deleted_at: now() }).eq('id', id).select(), 'a manager takes it back');
  ok(await owner.from('imports').update({ deleted_at: now() }).eq('id', id));
  assert.equal(await rice(), before);
  const gone = async (table, column, ids) => Object.fromEntries(ok(await owner.from(table).select().in(column, ids)).map((r) => [r[column], !!r.deleted_at]));
  assert.deepEqual(await gone('farmers', 'id', [pNew, pUsed]), { [pNew]: true, [pUsed]: false });
  assert.deepEqual(await gone('advances', 'farmer_id', [pNew, pUsed]), { [pNew]: true, [pUsed]: false }, 'an advance that was partly paid back stays');
  assert.deepEqual([await gone('buyers', 'id', [bNew]), await gone('debts', 'buyer_id', [bNew])], [{ [bNew]: true }, { [bNew]: true }]);
  refused(await owner.from('imports').update({ deleted_at: null }).eq('id', id), 'brought back', 'P0001');
});
