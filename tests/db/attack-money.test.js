// Attacks on the money: expenses, farmer advances (kasbon), orders, and many phones at once. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as } from './helpers/as-person.js';
import { day, denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

const nobody = as('');
let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, buyer, mill3, farmer2, buyer2, newFarmer, paddy, sale;
before(async () => {
  cast = await twoCompanies('m');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, buyer, mill3, farmer2, buyer2, newFarmer, paddy, sale } = cast);
});
after(() => cast?.finish());

// ------------------------------------------------------------ expenses, advances (kasbon), orders

test('advances: owners lend, the clerk takes them off purchases, never more than is owed', async () => {
  const f = await newFarmer('Pak Kasbon');
  refused(await clerk.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 500000 }), 'clerk lent money');
  refused(await accountant.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 500000 }), 'accountant lent money');
  refused(await rival.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 500000 }), 'rival lent money');
  refused(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: farmer2.id, amount_rp: 5 }), 'advance to a rival farmer');
  refused(await owner.from('advances').insert({ farmer_id: f.id, mill_id: mill3.id, amount_rp: 5 }), 'advance at a rival mill');
  const a = ok(await owner.from('advances').insert({ farmer_id: f.id, mill_id: mill.id, amount_rp: 500000 }).select().single());
  assert.equal(ok(await clerk.from('advances').select().eq('farmer_id', f.id)).length, 1, 'the clerk sees the advance');
  denied(await operator.from('advances').select(), 'operator sees advances');
  const buy = (adv) => paddy(clerk, { farmer_id: f.id, gross_kg: 100, advance_rp: adv }).select().single();
  assert.equal(Number(ok(await buy(300000)).advance_rp), 300000);
  assert.equal(Number(ok(await buy(999999)).advance_rp), 200000, 'capped at what is still owed');
  assert.equal(Number(ok(await buy(50000)).advance_rp), 0, 'nothing left to take off');
  refused(await owner.from('advances').update({ deleted_at: now() }).eq('id', a.id).select(), 'paid-back advance hidden');
  ok(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 900000 }));
  const small = ok(await paddy(clerk, { farmer_id: f.id, advance_rp: 80000 }).select().single());
  assert.equal(Number(small.advance_rp), 70000, 'never more than the purchase is worth');
  refused(await clerk.rpc('advance_left', { p_farmer: f.id }), 'internal sum callable');
  // the advance cannot be rewritten or quietly removed once paid back
  refused(await owner.from('advances').update({ amount_rp: 1 }).eq('id', a.id).select(), 'advance amount rewritten');
  const p = ok(await clerk.from('paddy_purchases').select().eq('farmer_id', f.id).gt('advance_rp', 0).limit(1).single());
  refused(await owner.from('paddy_purchases').update({ advance_rp: 0 }).eq('id', p.id).select(), 'advance taken off a purchase rewritten');
});

test('advances: a cash repayment can be no more than what is owed', async () => {
  const f = await newFarmer('Bu Lunas');
  ok(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 100000 }));
  refused(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, kind: 'repay', amount_rp: 100001 }), 'repaid more than owed');
  ok(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, kind: 'repay', amount_rp: 100000 }));
  refused(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, kind: 'repay', amount_rp: 1 }), 'repaid with nothing owed');
  refused(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 0 }), 'zero advance');
  refused(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 10, given_on: '2099-01-01' }), 'advance dated in the future');
});

test('expenses: money people record them, only owners and managers delete, nobody rewrites', async () => {
  const e = ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 1250000, spent_on: day() }).select().single());
  refused(await clerk.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 1 }), 'clerk recorded an expense');
  refused(await viewer.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 1 }), 'viewer recorded an expense');
  refused(await rival.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 1 }), 'rival recorded an expense');
  denied(await clerk.from('expenses').select(), 'clerk reads expenses');
  denied(await operator.from('expenses').select(), 'operator reads expenses');
  assert.ok(ok(await viewer.from('expenses').select()).length >= 1);
  refused(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'bribes', amount_rp: 1 }), 'unknown kind');
  refused(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 1, spent_on: '2099-01-01' }), 'future expense');
  refused(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 1, spent_on: '2025-01-01' }), 'accountant backdated an expense a long way');
  refused(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 1, note: 'x'.repeat(500) }), 'huge note');
  refused(await owner.from('expenses').update({ amount_rp: 1 }).eq('id', e.id).select(), 'expense rewritten');
  denied(await accountant.from('expenses').update({ deleted_at: now() }).eq('id', e.id).select(), 'accountant deleted an expense');
  ok(await owner.from('expenses').update({ deleted_at: now() }).eq('id', e.id).select().single());
  denied(await owner.from('expenses').delete().eq('id', e.id).select(), 'expense deleted for good');
});

test('orders: owners take them, sales count against them, and nothing else changes', async () => {
  const o = ok(await manager.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'rice', kg: 5000, price_per_kg: 12500, due_on: day() }).select().single());
  refused(await accountant.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 1 }), 'accountant took an order');
  refused(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer2.id, kg: 1 }), 'order for a rival buyer');
  assert.equal(ok(await operator.from('my_orders').select().eq('id', o.id)).length, 1, 'the operator sees orders');
  denied(await clerk.from('orders').select(), 'clerk sees orders');
  const other = ok(await owner.from('buyers').insert({ mill_id: mill.id, name: 'Toko Lain' }).select().single());
  refused(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: other.id, kg: 10, price_per_kg: 12500, order_id: o.id }), 'sale to another buyer counted on the order');
  refused(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'bran', kg: 10, price_per_kg: 3000, order_id: o.id }), 'bran counted on a rice order');
  refused(await owner.from('sales').insert({ mill_id: mill2.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12500, order_id: o.id }), 'another mill counted on the order');
  ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 1000, price_per_kg: 12500, order_id: o.id }));
  refused(await owner.from('orders').update({ kg: 1 }).eq('id', o.id).select(), 'order amount rewritten');
  denied(await accountant.from('orders').update({ closed_at: now() }).eq('id', o.id).select(), 'accountant closed an order');
  ok(await manager.from('orders').update({ closed_at: now() }).eq('id', o.id).select().single());
});

test('the advance and order totals only ever show your own company', async () => {
  const f = await newFarmer('Pak Saldo');
  ok(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 250000 }));
  ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 5000, advance_rp: 50000 }));
  const bal = ok(await clerk.from('advance_balance').select().eq('farmer_id', f.id).single());
  assert.equal(Number(bal.left_rp), 200000);
  denied(await rival.from('advance_balance').select().eq('farmer_id', f.id), 'rival sees the advance balance');
  denied(await operator.from('advance_balance').select(), 'operator sees advance balances');
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 300 }).select().single());
  ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 120, price_per_kg: 12000, order_id: o.id }));
  assert.equal(Number(ok(await operator.from('order_status').select().eq('order_id', o.id).single()).delivered_kg), 120);
  denied(await rival.from('order_status').select().eq('order_id', o.id), 'rival sees order progress');
  denied(await clerk.from('order_status').select(), 'clerk sees order progress');
  denied(await nobody.from('advance_balance').select());
  denied(await nobody.from('order_status').select());
});

// ------------------------------------------------------------ many phones at once, floods, odd dates

test('ten phones taking an advance off purchases at the same moment never take more than is owed', async () => {
  const f = await newFarmer('Pak Serentak');
  ok(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 250000 }));
  const phones = [clerk, manager, owner, clerk, manager, owner, clerk, manager, owner, clerk];
  const res = await Promise.all(phones.map((c) => paddy(c, { farmer_id: f.id, gross_kg: 100, advance_rp: 100000 }).select().single()));
  const taken = res.reduce((a, r) => a + Number(ok(r).advance_rp), 0);
  assert.equal(taken, 250000, 'exactly what was owed, no more');
  assert.equal(Number(ok(await owner.from('advance_balance').select().eq('farmer_id', f.id).single()).left_rp), 0);
});

test('cash repayments sent at the same moment never pay back more than is owed', async () => {
  const f = await newFarmer('Bu Serentak');
  ok(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 300000 }));
  const res = await Promise.all(Array.from({ length: 8 }, (_, i) => (i % 2 ? owner : manager).from('advances').insert({ mill_id: mill.id, farmer_id: f.id, kind: 'repay', amount_rp: 100000 }).select()));
  assert.equal(res.filter((r) => !r.error).length, 3, 'only three of 100,000 fit in 300,000');
  assert.equal(Number(ok(await owner.from('advance_balance').select().eq('farmer_id', f.id).single()).left_rp), 0);
});

test('hiding an advance while a purchase takes it off cannot leave a farmer owing less than zero', async () => {
  const f = await newFarmer('Pak Balapan');
  const a = ok(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 100000 }).select().single());
  const [hide, buy] = await Promise.all([
    owner.from('advances').update({ deleted_at: now() }).eq('id', a.id).select(),
    paddy(clerk, { farmer_id: f.id, gross_kg: 100, advance_rp: 100000 }).select().single(),
  ]);
  const took = buy.error ? 0 : Number(buy.data.advance_rp);
  const hid = !hide.error && hide.data.length === 1;
  assert.ok(!(hid && took > 0), 'both the hide and the take-off went through');
  const bal = ok(await owner.from('advance_balance').select().eq('farmer_id', f.id));
  assert.ok(bal.every((b) => Number(b.left_rp) >= 0), 'balance below zero');
});

test('one login cannot flood the books with expenses or advances', async () => {
  const many = (n, row) => Array.from({ length: n }, () => row());
  // the first 300 expenses in a day go in; the next is refused
  const e = ok(await accountant.from('expenses').insert(many(300, () => ({ mill_id: mill2.id, kind: 'other', amount_rp: 1 }))).select('id'));
  assert.equal(e.length, 300);
  refused(await accountant.from('expenses').insert({ mill_id: mill2.id, kind: 'other', amount_rp: 1 }), '301st expense in a day');
  const old = new Date(Date.now() - 10 * 864e5).toISOString();
  refused(await owner.from('expenses').insert({ mill_id: mill2.id, kind: 'other', amount_rp: 1, created_at: old, spent_on: old.slice(0, 10) }), '301st expense slipped in by backdating it');
  // the cap is per mill, so the other mill still works
  ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 1 }));
  const f = await newFarmer('Pak Banjir');
  const already = ok(await admin.from('advances').select('id').eq('mill_id', mill.id).gte('updated_at', new Date(Date.now() - 864e5).toISOString())).length;
  ok(await manager.from('advances').insert(many(500 - already, () => ({ mill_id: mill.id, farmer_id: f.id, amount_rp: 1 }))));
  refused(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 1 }), '501st advance in a day');
  // clean up as the database owner, so later tests are not blocked by the limits
  ok(await admin.from('expenses').delete().eq('mill_id', mill2.id).eq('amount_rp', 1));
  ok(await admin.from('advances').delete().eq('farmer_id', f.id));
});

test('an order delivery date must be sensible, and a closed order stays closed', async () => {
  const day = (k) => new Date(Date.now() + 7 * 3600000 + k * 864e5).toISOString().slice(0, 10);
  refused(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: '2099-01-01' }), 'order due in 2099');
  refused(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: day(-90) }), 'order due 90 days ago');
  ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: day(365) }));
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: day(-5) }).select().single());
  ok(await owner.from('orders').update({ closed_at: now() }).eq('id', o.id).select().single());
  refused(await owner.from('orders').update({ closed_at: null }).eq('id', o.id).select(), 'closed order reopened');
  refused(await owner.from('orders').update({ due_on: day(1) }).eq('id', o.id).select(), 'order date rewritten');
});

test('a sale saved with no signal for an order removed meanwhile is kept, without the order', async () => {
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 100 }).select().single());
  ok(await owner.from('orders').update({ deleted_at: now() }).eq('id', o.id).select().single());
  const s = ok(await sale(owner, { order_id: o.id }).select().single());
  assert.equal(s.order_id, null);
  // a rival's removed order is not quietly dropped: the link check still refuses it
  const ro = ok(await rival.from('orders').insert({ mill_id: mill3.id, buyer_id: buyer2.id, kg: 100 }).select().single());
  ok(await rival.from('orders').update({ deleted_at: now() }).eq('id', ro.id).select().single());
  refused(await sale(owner, { order_id: ro.id }), 'sale linked to a rival order');
});

test('change times on expenses, advances and orders move by themselves and cannot be faked', async () => {
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 100, updated_at: '2001-01-01T00:00:00Z' }).select().single());
  assert.ok(Date.parse(o.updated_at) > Date.now() - 60000, 'a faked change time was kept');
  await new Promise((r) => setTimeout(r, 20));
  const c = ok(await owner.from('orders').update({ closed_at: now() }).eq('id', o.id).select().single());
  assert.ok(Date.parse(c.updated_at) > Date.parse(o.updated_at), 'closing did not move the change time');
  const e = ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'repair', amount_rp: 5 }).select().single());
  refused(await owner.from('expenses').update({ updated_at: '2001-01-01T00:00:00Z', amount_rp: 6 }).eq('id', e.id).select(), 'expense rewritten with a faked change time');
  denied(await rival.from('expenses').select().gte('updated_at', '2000-01-01'), 'rival reads changed expenses');
  denied(await rival.from('advances').select().gte('updated_at', '2000-01-01'), 'rival reads changed advances');
  denied(await rival.from('orders').select().eq('mill_id', mill.id), 'rival reads orders');
});
