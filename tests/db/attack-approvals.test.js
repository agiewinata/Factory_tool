// Attacks on the owner's approvals, payment times and the cash box. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

const nobody = as('');
let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, buyer, newFarmer, newBuyer, paddy;
before(async () => {
  cast = await twoCompanies('v');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, mill, buyer, newFarmer, newBuyer, paddy } = cast);
});
after(() => cast?.finish());

const setLimit = async (v) => ok(await owner.from('mills').update({ approve_over_rp: v }).eq('id', mill.id).select().single());

// ------------------------------------------------------------ keeping the business honest

test('approvals: above the owner\'s limit, advances and expenses wait, and only the owner says yes', async () => {
  denied(await manager.from('mills').update({ approve_over_rp: 1 }).eq('id', mill.id).select(), 'manager changed the approval limit');
  await setLimit(1000000);
  try {
    const f = await newFarmer('Pak Setuju');
    const big = ok(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 2000000, approved_at: now(), approved_by: manager.id }).select().single());
    assert.equal(big.approved_at, null, 'a big advance went through without the owner');
    const bal = ok(await owner.from('advance_balance').select().eq('farmer_id', f.id));
    assert.ok(!bal.length || Number(bal[0].left_rp) === 0, 'a waiting advance already counts');
    const p = ok(await paddy(clerk, { farmer_id: f.id, gross_kg: 100, advance_rp: 100000 }).select().single());
    assert.equal(Number(p.advance_rp), 0, 'a waiting advance was taken off a purchase');
    refused(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, kind: 'repay', amount_rp: 1 }), 'repaid an advance that is still waiting');
    refused(await manager.from('advances').update({ approved_at: now() }).eq('id', big.id).select(), 'manager approved their own advance');
    denied(await accountant.from('advances').update({ approved_at: now() }).eq('id', big.id).select(), 'accountant approved an advance');
    const yes = ok(await owner.from('advances').update({ approved_at: '2001-01-01T00:00:00Z' }).eq('id', big.id).select().single());
    assert.ok(Date.parse(yes.approved_at) > Date.now() - 60000, 'the approval time was faked');
    assert.equal(yes.approved_by, owner.id);
    assert.equal(Number(ok(await owner.from('advance_balance').select().eq('farmer_id', f.id).single()).left_rp), 2000000);
    refused(await owner.from('advances').update({ approved_at: null }).eq('id', big.id).select(), 'approval taken back quietly');
    const small = ok(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 1000000 }).select().single());
    assert.ok(small.approved_at, 'an advance at the limit had to wait');
    const own = ok(await owner.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 5000000 }).select().single());
    assert.ok(own.approved_at, 'the owner\'s own advance had to wait');
    // saying no: the owner hides it, and it never counts
    const no = ok(await manager.from('advances').insert({ mill_id: mill.id, farmer_id: f.id, amount_rp: 3000000 }).select().single());
    ok(await owner.from('advances').update({ deleted_at: now() }).eq('id', no.id).select().single());
    refused(await owner.from('advances').update({ approved_at: now() }).eq('id', no.id).select(), 'a refused advance approved later');
    const e = ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'repair', amount_rp: 1500000 }).select().single());
    assert.equal(e.approved_at, null, 'a big expense went through without the owner');
    refused(await manager.from('expenses').update({ approved_at: now() }).eq('id', e.id).select(), 'manager approved an expense');
    ok(await owner.from('expenses').update({ approved_at: now() }).eq('id', e.id).select().single());
  } finally { await setLimit(null); }
});

test('approvals: paying a farmer above the limit needs the owner\'s yes first', async () => {
  await setLimit(500000);
  try {
    const f = await newFarmer('Pak Bayar Besar');
    const p = ok(await paddy(clerk, { farmer_id: f.id, gross_kg: 1000 }).select().single());
    const r = await manager.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select();
    refused(r, 'manager paid a big purchase without the owner');
    assert.equal(r.error.hint, 'needs_ok');
    refused(await manager.from('paddy_purchases').update({ pay_ok_at: now() }).eq('id', p.id).select(), 'manager approved the payment');
    refused(await paddy(manager, { farmer_id: f.id, gross_kg: 1000, paid: true }), 'manager recorded a big purchase as paid');
    ok(await owner.from('paddy_purchases').update({ pay_ok_at: now() }).eq('id', p.id).select().single());
    const paid = ok(await manager.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select().single());
    assert.ok(paid.paid && paid.pay_ok_by && paid.paid_at);
    refused(await owner.from('paddy_purchases').update({ pay_ok_at: null }).eq('id', p.id).select(), 'approval taken back');
    const small = ok(await paddy(clerk, { farmer_id: f.id }).select().single());
    ok(await manager.from('paddy_purchases').update({ paid: true }).eq('id', small.id).select().single());
  } finally { await setLimit(null); }
});

test('payment times are set by the server and cannot be faked', async () => {
  const s = ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 1, price_per_kg: 10, paid: true, paid_at: '2001-01-01T00:00:00Z' }).select().single());
  assert.ok(Date.parse(s.paid_at) > Date.now() - 60000);
  refused(await owner.from('sales').update({ paid_at: '2001-01-01T00:00:00Z' }).eq('id', s.id).select().single().then((r) => (r.data && Date.parse(r.data.paid_at) < Date.now() - 60000 ? r : { error: { message: 'kept' } })), 'paid time rewritten');
});

test('cash counts: the server works out what should be there, and nobody can bend it', async () => {
  const m = ok(await owner.from('mills').insert({ org_id: org, name: 'Kas Test', capacity_t_day: 10 }).select().single());
  const first = ok(await accountant.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1000000, expected_rp: 1, parts: { fake: 1 } }).select().single());
  assert.equal(first.expected_rp, null, 'the first count only sets what is in the box');
  await new Promise((r) => setTimeout(r, 30));
  const f = await newFarmer('Pak Kas', m), toko = await newBuyer('Toko Kas', m);
  ok(await owner.from('sales').insert({ mill_id: m.id, buyer_id: toko.id, kg: 100, price_per_kg: 3000, paid: true })); // +300,000
  const p = ok(await owner.from('paddy_purchases').insert({ mill_id: m.id, farmer_id: f.id, gross_kg: 50, moisture_pct: 20, price_per_kg: 6000 }).select().single());
  ok(await owner.from('paddy_purchases').update({ paid: true }).eq('id', p.id)); // -300,000
  ok(await accountant.from('expenses').insert({ mill_id: m.id, kind: 'diesel', amount_rp: 50000 })); // -50,000
  ok(await owner.from('advances').insert({ farmer_id: f.id, mill_id: m.id, amount_rp: 100000 })); // -100,000
  ok(await owner.from('advances').insert({ farmer_id: f.id, mill_id: m.id, kind: 'repay', amount_rp: 20000 })); // +20,000
  const second = ok(await manager.from('cash_counts').insert({ mill_id: m.id, counted_rp: 850000, expected_rp: 850000, created_at: '2001-01-01T00:00:00Z' }).select().single());
  assert.equal(Number(second.expected_rp), 870000, 'expected cash');
  assert.deepEqual(second.parts, { opening: 1000000, sales: 300000, repaid: 20000, paddy: 300000, expenses: 50000, advances: 100000, toll: 0, oldIn: 0, oldOut: 0 });
  assert.ok(Date.parse(second.created_at) > Date.now() - 60000, 'count time faked');
  refused(await clerk.from('cash_counts').insert({ mill_id: mill.id, counted_rp: 1 }), 'clerk counted cash');
  refused(await operator.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1 }), 'operator counted cash');
  refused(await rival.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1 }), 'rival counted cash');
  denied(await clerk.from('cash_counts').select(), 'clerk reads cash counts');
  denied(await viewer.from('cash_counts').select(), 'viewer reads cash counts');
  denied(await rival.from('cash_counts').select().eq('mill_id', m.id), 'rival reads cash counts');
  refused(await owner.from('cash_counts').update({ counted_rp: 870000 }).eq('id', second.id).select(), 'cash count rewritten');
  refused(await owner.from('cash_counts').update({ expected_rp: 850000 }).eq('id', second.id).select(), 'expected cash rewritten');
  denied(await manager.from('cash_counts').update({ deleted_at: now() }).eq('id', second.id).select(), 'manager hid a short count');
  ok(await owner.from('cash_counts').update({ deleted_at: now() }).eq('id', second.id).select().single());
  denied(await owner.from('cash_counts').delete().eq('id', first.id).select(), 'cash count deleted for good');
  refused(await accountant.from('cash_counts').insert({ mill_id: m.id, counted_rp: -5 }), 'negative cash');
  // one login cannot flood cash counts either (50 a day per mill)
  ok(await accountant.from('cash_counts').insert(Array.from({ length: 48 }, () => ({ mill_id: m.id, counted_rp: 1 }))));
  refused(await accountant.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1 }), '51st cash count in a day');
  ok(await admin.from('mills').delete().eq('id', m.id));
});
