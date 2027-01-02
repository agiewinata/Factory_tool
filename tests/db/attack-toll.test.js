// Jasa giling: what belongs to somebody else never mixes with the mill's own, nobody hands out or writes off more than there is,
// and the fee stays hidden from the gate and the operator. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, mill, mill2, mill3, tollLot;
before(async () => {
  cast = await twoCompanies('j');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, mill, mill2, mill3, tollLot } = cast);
});
after(() => cast?.finish());

const out = (who, lot_id, extra = {}) => who.from('toll_outs').insert({ mill_id: mill.id, lot_id, kg: 1000, taken_by: 'Bu Titip', ...extra });
const fee = (who, lot_id, amount_rp, extra = {}) => who.from('toll_fees').insert({ mill_id: mill.id, lot_id, amount_rp, ...extra });
const run = (who, lot_id, paddy_kg, extra = {}) => who.from('toll_runs').insert({ mill_id: mill.id, lot_id, paddy_kg, rice_kg: paddy_kg * 0.6, ...extra });
const stock = async (who = owner, at = mill) => Object.fromEntries(ok(await who.from('mill_stock').select().eq('mill_id', at.id)).map((r) => [r.item, Number(r.kg)]));
const gained = (a, b) => Object.fromEntries(['paddy', 'rice', 'broken', 'bran', 'husk'].map((k) => [k, Math.round(((b[k] ?? 0) - (a[k] ?? 0)) * 10) / 10]));
const lotOf = async (id, who = owner) => ok(await who.from('toll_lots').select().eq('id', id).single());

test('somebody else\'s paddy never enters the stock; only what the mill may keep does', async () => {
  const before = await stock();
  await tollLot(mill, {}, 10000); // 5,000 kg milled: 3,000 rice, 200 broken, 500 bran, 1,000 husk; the extras stay at the mill
  const cash = await stock();
  assert.deepEqual(gained(before, cash), { paddy: 0, rice: 0, broken: 200, bran: 500, husk: 1000 });
  await tollLot(mill, { fee_how: 'share', fee_rp: null, fee_pct: 10, extras: 'owner' }, 10000);
  const share = await stock();
  assert.deepEqual(gained(cash, share), { paddy: 0, rice: 300, broken: 0, bran: 0, husk: 0 }, 'a tenth of 3,000 kg is the fee');
  await tollLot(mill, { rice_pct: 62, extras: 'owner' }, 10000);
  assert.deepEqual(gained(share, await stock()), { paddy: 0, rice: -100, broken: 0, bran: 0, husk: 0 }, '62 from 100 was agreed and 60 came out: the mill makes up 100 kg');
  for (const who of [operator, accountant, viewer, manager]) assert.deepEqual(await stock(who), await stock(), 'the same stock for everyone who may see it');
  assert.deepEqual(await stock(clerk), {});
});

test('nobody mills, hands out or writes as paid more than there is', async () => {
  const { lot_id } = await tollLot(mill, {}, 10000); // 5,000 kg left, 3,000 kg of rice to hand back, Rp 1,500,000 to pay
  refused(await run(operator, lot_id, 5001), 'more paddy milled than was brought', 'P0001');
  refused(await out(manager, lot_id, { kg: 3001 }), 'more rice handed out than is theirs', 'P0001');
  refused(await out(manager, lot_id, { item: 'bran', kg: 1 }), 'bran handed out that the mill keeps', 'P0001');
  refused(await out(manager, lot_id, { item: 'paddy', kg: 5001 }), 'more paddy given back than there is', 'P0001');
  refused(await fee(accountant, lot_id, 1_500_001), 'more paid than the fee', 'P0001');
  // two at the same moment cannot both slip under it
  const both = await Promise.all([out(manager, lot_id, { kg: 2000 }), out(owner, lot_id, { kg: 2000 })]);
  assert.equal(both.filter((r) => r.error).length, 1, 'the same rice was handed out twice');
  // a result cannot be taken away from under what was handed back or paid
  const [result] = ok(await owner.from('toll_runs').select().eq('lot_id', lot_id));
  refused(await manager.from('toll_runs').update({ deleted_at: now() }).eq('id', result.id), 'a result hidden after its rice was handed back', 'P0001');
  refused(await manager.from('toll_lots').update({ deleted_at: now() }).eq('id', lot_id), 'a lot removed with its rice gone', 'P0001');
});

test('a lot is settled by itself when everything is milled, handed back and paid, and by nobody else', async () => {
  const { lot_id } = await tollLot(mill, {}, 10000);
  ok(await manager.from('toll_lots').update({ settled_at: now() }).eq('id', lot_id));
  assert.equal((await lotOf(lot_id)).settled_at, null, 'settled by hand');
  ok(await run(operator, lot_id, 5000));
  ok(await out(manager, lot_id, { kg: 6000 }));
  assert.equal((await lotOf(lot_id)).settled_at, null, 'the fee is still open');
  const paid = ok(await fee(accountant, lot_id, 3_000_000).select().single());
  assert.ok((await lotOf(lot_id)).settled_at);
  denied(await accountant.from('toll_fees').update({ deleted_at: now() }).eq('id', paid.id).select(), 'the accountant takes a payment away');
  ok(await manager.from('toll_fees').update({ deleted_at: now() }).eq('id', paid.id));
  assert.equal((await lotOf(lot_id)).settled_at, null, 'open again when the payment was a mistake');
  // closed by a person: nothing more is added, and it stays closed
  ok(await manager.from('toll_lots').update({ closed_at: '2020-01-01' }).eq('id', lot_id));
  assert.ok(Date.parse((await lotOf(lot_id)).closed_at) > Date.now() - 60000, 'a made-up closing time');
  refused(await fee(owner, lot_id, 1), 'paid on a closed lot', 'P0001');
  refused(await owner.from('toll_lots').update({ closed_at: null }).eq('id', lot_id), 'a closed lot opened again', 'P0001');
});

test('the terms: agreed by the owner or manager, never rewritten, and after milling only the owner gives others', async () => {
  const { owner_id, lot_id } = await tollLot(mill, {}, 10000);
  const terms = (who, extra = {}) => who.from('toll_terms').insert({ mill_id: mill.id, owner_id, fee_how: 'paddy', fee_rp: 1, ...extra });
  for (const who of [clerk, operator, accountant, viewer, rival]) refused(await terms(who), 'terms from someone who may not agree them', '42501');
  refused(await terms(owner, { fee_how: 'share', fee_rp: null }), 'a share without a number', '23514');
  const cheap = ok(await terms(manager).select().single());
  assert.notEqual((await lotOf(lot_id)).terms_id, cheap.id, 'new terms reached an old lot by themselves');
  refused(await manager.from('toll_lots').update({ terms_id: cheap.id }).eq('id', lot_id), 'a manager made the fee smaller after milling', '42501');
  ok(await owner.from('toll_lots').update({ terms_id: cheap.id }).eq('id', lot_id));
  const other = await tollLot(mill, {}, 10000), theirs = (await lotOf(other.lot_id)).terms_id;
  refused(await owner.from('toll_lots').update({ terms_id: theirs }).eq('id', lot_id), 'the terms of somebody else', 'P0001');
  // a lot before anything was agreed: the rice waits until somebody fills in the terms
  const late = ok(await clerk.from('toll_owners').insert({ mill_id: mill.id, name: 'Bulog' }).select().single());
  const open = ok(await clerk.from('toll_lots').insert({ mill_id: mill.id, owner_id: late.id, paddy_kg: 1000, terms_id: theirs, settled_at: now() }).select().single());
  assert.deepEqual([open.terms_id, open.settled_at], [null, null], 'the gate chose the terms');
  ok(await run(operator, open.id, 1000));
  refused(await out(owner, open.id, { kg: 1 }), 'rice handed out before anything was agreed', 'P0001');
});

test('the gate and the operator get the work, never the money, and the operator no phone number', async () => {
  const { owner_id, lot_id } = await tollLot(mill, {}, 10000);
  ok(await manager.from('toll_owners').update({ phone: '081234567890' }).eq('id', owner_id));
  for (const who of [clerk, operator]) for (const t of ['toll_terms', 'toll_fees', 'toll_outs']) denied(await who.from(t).select(), `${t} of someone who sees no money`);
  const seen = ok(await operator.from('toll_results').select().eq('lot_id', lot_id));
  assert.ok(seen.length && seen.every((r) => r.fee_rp === null && r.due_kg === null && r.kept_kg === null), 'the fee can be worked out');
  denied(await operator.from('toll_owners').select());
  const name = async (who) => ok(await who.from('my_toll_owners').select().eq('id', owner_id).single());
  assert.deepEqual([(await name(operator)).phone, (await name(clerk)).phone], [null, '081234567890']);
  assert.equal(Number(ok(await accountant.from('toll_results').select().eq('lot_id', lot_id))[0].fee_rp), 1_500_000);
});

test('every lot gets a number of its own at its mill, and nobody chooses it', async () => {
  const { owner_id } = await tollLot(mill, {}, 10000);
  const many = await Promise.all(Array.from({ length: 6 }, () => clerk.from('toll_lots').insert({ mill_id: mill.id, owner_id, paddy_kg: 10, code: 'T999999-1' }).select().single()));
  const codes = many.map((r) => ok(r).code);
  assert.equal(new Set(codes).size, 6, String(codes));
  assert.ok(codes.every((c) => /^T\d{6}-\d+$/.test(c) && c !== 'T999999-1'), String(codes));
  refused(await owner.from('toll_lots').update({ code: 'T1' }).eq('code', codes[0]).eq('mill_id', mill.id), 'a number rewritten', 'P0001');
});

test('nothing of a lot can point at another mill or another company', async () => {
  const mine = await tollLot(mill, {}, 10000), away = await tollLot(mill2, {}, 10000);
  for (const [table, extra] of Object.entries({ toll_runs: { paddy_kg: 10, rice_kg: 6 }, toll_outs: { kg: 1, taken_by: 'X' }, toll_fees: { amount_rp: 1 }, drying_loads: { wet_kg: 10, wet_pct: 20 } })) {
    refused(await owner.from(table).insert({ mill_id: mill.id, lot_id: away.lot_id, ...extra }), `${table} for a lot of another mill`, 'P0001');
    refused(await rival.from(table).insert({ mill_id: mill3.id, lot_id: mine.lot_id, ...extra }), `${table} for a lot of another company`, 'P0001');
    denied(await rival.from(table).select().eq('lot_id', mine.lot_id), `a rival reads ${table}`);
  }
  refused(await owner.from('toll_lots').insert({ mill_id: mill.id, owner_id: away.owner_id, paddy_kg: 10 }), 'a lot for an owner of another mill', 'P0001');
  for (const t of ['toll_lots', 'toll_owners', 'toll_terms', 'toll_results', 'my_toll_owners']) assert.ok(ok(await rival.from(t).select()).every((r) => r.mill_id === mill3.id), t);
});

test('the fee is income of the mill: in the cash box when it was paid in cash, and in the sales of the month for the tax', async () => {
  const month = async () => ok(await owner.from('monthly_turnover').select().eq('mill_id', mill2.id)).reduce((a, r) => a + Number(r.total_rp), 0);
  const count = (counted_rp) => owner.from('cash_counts').insert({ mill_id: mill2.id, counted_rp }).select().single();
  ok(await count(1000));
  const before = await month(), { lot_id } = await tollLot(mill2, {}, 10000);
  assert.equal(await month() - before, 1_500_000);
  ok(await owner.from('toll_fees').insert([{ mill_id: mill2.id, lot_id, amount_rp: 70, created_at: '2026-06-01', paid_at: '2026-06-01' }, { mill_id: mill2.id, lot_id, amount_rp: 30, how: 'transfer', created_at: now(), paid_at: now() }].map((r) => ({ how: 'cash', ...r }))));
  const c = ok(await count(1070));
  assert.deepEqual([Number(c.expected_rp), Number(c.parts.toll)], [1070, 70], 'dated back, and still in the box it went into');
});

test('drying somebody else\'s paddy takes the water out of what is left of it, and finishes once', async () => {
  const { lot_id } = await tollLot(mill, {}, 10000), kg = async () => Number(ok(await admin.sql('select paddy from public.toll_left($1)', [lot_id]))[0].paddy);
  const load = ok(await operator.from('drying_loads').insert({ mill_id: mill.id, lot_id, wet_kg: 5000, wet_pct: 24 }).select().single());
  assert.equal(await kg(), 5000);
  refused(await operator.from('drying_loads').update({ dry_kg: 4400 }).eq('id', load.id), 'half finished', '23514');
  refused(await operator.from('drying_loads').update({ dry_kg: 5001, dry_pct: 14, done_at: now() }).eq('id', load.id), 'heavier after drying', '23514');
  ok(await operator.from('drying_loads').update({ dry_kg: 4400, dry_pct: 14, fuel: 'husk', fuel_amount: 300, done_at: now() }).eq('id', load.id));
  assert.equal(await kg(), 4400);
  refused(await operator.from('drying_loads').update({ dry_kg: 4300 }).eq('id', load.id), 'finished twice', 'P0001');
  refused(await operator.from('drying_loads').update({ deleted_at: now() }).eq('id', load.id), 'the operator takes a load away', '42501');
  refused(await run(operator, lot_id, 4401), 'the water was milled', 'P0001');
  ok(await run(operator, lot_id, 4400));
});
