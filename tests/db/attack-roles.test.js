// Who sees what, looked at once more (db/19): the company and one mill of it, staff names, money in the row of a mill, phone numbers,
// and a payment that stays a payment. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, newPerson } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, mail, paddy, sale;
/** The same jobs, but only at the first mill. */
const here = {};
before(async () => {
  cast = await twoCompanies('r');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, mail, paddy, sale } = cast);
  for (const role of ['manager', 'accountant', 'viewer', 'operator']) {
    here[role] = await newPerson(mail(`one-${role}`));
    ok(await owner.from('memberships').insert({ org_id: org, email: mail(`one-${role}`), role, mill_id: mill.id }));
  }
});
after(() => cast?.finish());

test('the tax is about all mills, so someone of one mill neither reads nor changes it', async () => {
  for (const role of ['manager', 'accountant', 'viewer']) denied(await here[role].from('tax_settings').select(), `a ${role} of one mill reads the tax`);
  denied(await here.accountant.from('tax_settings').update({ pph25_monthly: 1 }).eq('org_id', org).select(), 'an accountant of one mill sets the tax of all');
  for (const who of [owner, manager, accountant, viewer]) assert.equal(ok(await who.from('tax_settings').select()).length, 1);
  assert.equal(ok(await accountant.from('tax_settings').update({ pph25_monthly: 5 }).eq('org_id', org).select()).length, 1);
});

test('a permit of the whole company, and its document, is for people of the whole company', async () => {
  const whole = { org_id: org, mill_id: null, kind: 'nib', name: 'NIB' };
  refused(await here.manager.from('permits').insert(whole), 'a manager of one mill adds a permit of the company', '42501');
  const permit = ok(await manager.from('permits').insert(whole).select().single());
  denied(await here.manager.from('permits').update({ deleted_at: now() }).eq('id', permit.id).select(), 'a manager of one mill removes it');
  const file = { org_id: org, permit_id: permit.id, name: 'nib.pdf', type: 'application/pdf', size: 10 };
  refused(await here.manager.from('files').insert(file), 'a manager of one mill adds its document', '42501');
  const { id } = ok(await manager.from('files').insert(file).select().single());
  denied(await here.manager.from('files').update({ deleted_at: now() }).eq('id', id).select(), 'a manager of one mill removes its document');
  assert.equal(ok(await here.manager.from('permits').select().eq('id', permit.id)).length, 1, 'reading it is fine');
  ok(await here.manager.from('permits').insert({ ...whole, mill_id: mill.id }));
  refused(await here.manager.from('permits').insert({ ...whole, mill_id: mill2.id }), 'a permit of a mill that is not theirs', '42501');
});

test('someone of one mill sees the names of the people there, and not of the other mill', async () => {
  const away = await newPerson(mail('away'));
  ok(await owner.from('memberships').insert({ org_id: org, email: away.email, role: 'clerk', mill_id: mill2.id }));
  const emails = async (who) => ok(await who.from('org_people').select()).map((p) => p.email);
  for (const who of [here.manager, here.accountant]) {
    const seen = await emails(who);
    assert.ok(seen.includes(clerk.email) && seen.includes(owner.email) && !seen.includes(away.email), String(seen));
  }
  for (const who of [owner, manager]) assert.ok((await emails(who)).includes(away.email));
  for (const who of [clerk, operator, viewer, rival, here.viewer]) assert.ok(!(await emails(who)).includes(clerk.email), 'the emails of the staff');
});

test('the operator sees an order without its price, and the gate no order at all', async () => {
  const buyer = ok(await owner.from('buyers').insert({ mill_id: mill.id, name: 'Toko Order' }).select().single());
  const order = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 900, price_per_kg: 13100 }).select().single());
  denied(await operator.from('orders').select(), 'the operator reads the orders with their price');
  for (const who of [operator, here.operator]) {
    const seen = ok(await who.from('my_orders').select().eq('id', order.id).single());
    assert.deepEqual([Number(seen.kg), seen.price_per_kg], [900, null]);
  }
  for (const who of [owner, manager, accountant, viewer]) assert.equal(ok(await who.from('my_orders').select().eq('id', order.id).single()).price_per_kg, 13100);
  for (const who of [clerk, rival]) denied(await who.from('my_orders').select(), 'an order');
});

test('the gate and the operator get their mill without its costs and limits, and only through my_mills', async () => {
  ok(await owner.from('mills').update({ approve_over_rp: 5_000_000, milling_cost_per_kg: 480 }).eq('id', mill.id));
  for (const who of [clerk, operator, here.operator]) {
    denied(await who.from('mills').select(), 'the row of a mill with its costs');
    const m = ok(await who.from('my_mills').select().eq('id', mill.id).single());
    assert.deepEqual([m.name, m.milling_cost_per_kg, m.byproduct_per_kg, m.approve_over_rp], ['Indramayu', null, null, null]);
  }
  for (const who of [owner, manager, accountant, viewer]) assert.equal(ok(await who.from('my_mills').select().eq('id', mill.id).single()).milling_cost_per_kg, 480);
  assert.ok(ok(await rival.from('my_mills').select()).every((m) => m.org_id !== org));
});

test('the operator picks a farmer by name, without a phone number or village', async () => {
  const f = ok(await clerk.from('farmers').insert({ mill_id: mill.id, name: 'Pak Rahasia', phone: '081234567890', village: 'Lohbener' }).select().single());
  assert.deepEqual(ok(await operator.from('farmers').select().eq('id', f.id)), []);
  const seen = async (who) => { const r = ok(await who.from('my_farmers').select().eq('id', f.id).single()); return [r.name, r.phone, r.village]; };
  assert.deepEqual(await seen(operator), ['Pak Rahasia', null, null]);
  for (const who of [owner, clerk, viewer]) assert.deepEqual(await seen(who), ['Pak Rahasia', '081234567890', 'Lohbener']);
  assert.equal(ok(await operator.from('farmers').insert({ mill_id: mill.id, name: 'Pak Baru' }).select().single()).name, 'Pak Baru', 'the operator can still add one');
  denied(await rival.from('my_farmers').select().eq('id', f.id));
});

test('a payment stays a payment: only the owner can take it back', async () => {
  const p = ok(await paddy(owner, { paid: true }).select().single()), s = ok(await sale(owner, { paid: true }).select().single());
  refused(await manager.from('paddy_purchases').update({ paid: false }).eq('id', p.id), 'a manager un-pays a purchase', '42501');
  for (const who of [manager, accountant]) refused(await who.from('sales').update({ paid: false }).eq('id', s.id), 'a sale un-paid', '42501');
  ok(await owner.from('sales').update({ paid: false }).eq('id', s.id));
  const again = ok(await owner.from('sales').select().eq('id', s.id).single());
  assert.deepEqual([again.paid, again.paid_at, again.paid_how], [false, null, null]);
});

test('someone who was taken off the team, or got another role, has lost the old one at the very next question', async () => {
  const p = await newPerson(mail('moves'));
  const member = (role, mill_id = null) => owner.from('memberships').insert({ org_id: org, email: p.email, role, mill_id }).select().single();
  const reads = async () => Object.fromEntries(await Promise.all(['sales', 'paddy_purchases', 'milling_runs', 'expenses', 'my_mills'].map(async (t) => [t, ok(await p.from(t).select()).length > 0])));
  ok(await sale(owner)); ok(await paddy(owner)); ok(await owner.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 100, rice_kg: 60 })); ok(await owner.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 5 }));
  const first = ok(await member('manager'));
  assert.deepEqual(await reads(), { sales: true, paddy_purchases: true, milling_runs: true, expenses: true, my_mills: true });
  ok(await owner.from('memberships').delete().eq('id', first.id));
  assert.deepEqual(await reads(), { sales: false, paddy_purchases: false, milling_runs: false, expenses: false, my_mills: false });
  refused(await sale(p), 'a sale from someone who was removed', '42501');
  const second = ok(await member('operator', mill.id));
  assert.deepEqual(await reads(), { sales: false, paddy_purchases: false, milling_runs: true, expenses: false, my_mills: true });
  refused(await sale(p), 'a sale with the old role', '42501');
  ok(await owner.from('memberships').delete().eq('id', second.id));
});

test('one login cannot flood a mill with records or photos', async () => {
  const fill = (table, columns, values, n) => admin.sql(`insert into public.${table} (mill_id, ${columns}) select $1, ${values} from generate_series(1, ${n})`, [mill2.id]);
  const buyer = await cast.newBuyer('Toko Banjir', mill2);
  ok(await fill('sales', 'buyer_id, kg, price_per_kg', `'${buyer.id}', 1, 1`, 3000));
  refused(await owner.from('sales').insert({ mill_id: mill2.id, buyer_id: buyer.id, kg: 1, price_per_kg: 1 }), 'one sale too many', 'P0001');
  ok(await fill('stock_adjustments', 'item, kg', `'rice', 1`, 500));
  refused(await manager.from('stock_adjustments').insert({ mill_id: mill2.id, item: 'rice', kg: 1 }), 'one recount too many', 'P0001');
  ok(await admin.sql(`insert into public.scale_photos (path) select $1 || '/' || gen_random_uuid() || '.jpg' from generate_series(1, 500)`, [mill2.id]));
  refused(await owner.sql('insert into public.scale_photos (path) values ($1)', [`${mill2.id}/${crypto.randomUUID()}.jpg`]), 'one photo too many', 'P0001');
  ok(await owner.sql('insert into public.scale_photos (path) values ($1)', [`${mill.id}/${crypto.randomUUID()}.jpg`]));
});
