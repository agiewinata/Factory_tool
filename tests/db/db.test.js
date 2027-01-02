// Checks the database rules: who sees and changes what. Needs a database on which `npm run db:setup` ran
// (TEST_DATABASE_URL or DATABASE_URL). Run: npm run test:db
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, cleanUp, newPerson, startCompany } from './helpers/as-person.js';

const end = `-${Date.now().toString(36)}@test.local`;
const mail = (who) => who + end;
const user = (who, confirmed) => newPerson(mail(who), confirmed);
const ok = (r) => { assert.ifError(r.error); return r.data; };
const denied = (r) => assert.ok(r.error, 'expected the database to refuse this');

let owner, clerk, operator, accountant, viewer, stranger, org, mill, mill2, farmer, buyer;

before(async () => {
  owner = await user('owner');
  org = ok(await startCompany(owner, { p_name: 'PB Winata', p_mill_name: 'Indramayu', p_capacity: 60 }));
  mill = ok(await owner.from('mills').select().eq('org_id', org).single());
  mill2 = ok(await owner.from('mills').insert({ org_id: org, name: 'Subang', capacity_t_day: 40 }).select().single());
  for (const [who, role, m] of [['clerk', 'clerk', mill.id], ['operator', 'operator', null], ['accountant', 'accountant', null], ['viewer', 'viewer', null]]) {
    ok(await owner.from('memberships').insert({ org_id: org, email: mail(who), role, mill_id: m }));
  }
  [clerk, operator, accountant, viewer, stranger] = await Promise.all(['clerk', 'operator', 'accountant', 'viewer', 'stranger'].map((w) => user(w)));
  farmer = ok(await clerk.from('farmers').insert({ mill_id: mill.id, name: 'Pak Darto' }).select().single());
  buyer = ok(await owner.from('buyers').insert({ mill_id: mill.id, name: 'CV Beras Makmur' }).select().single());
});

after(() => cleanUp(end));

test('a new company comes with its first mill, machines and tax settings', async () => {
  assert.equal(mill.name, 'Indramayu');
  assert.equal(Number(mill.capacity_t_day), 60);
  assert.equal(ok(await owner.from('machines').select().eq('mill_id', mill.id)).length, 4);
  assert.equal(ok(await owner.from('tax_settings').select().eq('org_id', org)).length, 1);
  const me = ok(await owner.from('memberships').select().eq('org_id', org).eq('email', mail('owner')));
  assert.equal(me[0].role, 'owner');
});

test('the gate clerk records trucks and paddy, but sees no money screens', async () => {
  const gv = ok(await clerk.from('gate_visits').insert({ mill_id: mill.id, plate: 'E 1234 AB', farmer_id: farmer.id }).select().single());
  const p = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gate_visit_id: gv.id, gross_kg: 8420, moisture_pct: 22.4, deduction_kg: 120, price_per_kg: 7650 }).select().single());
  assert.equal(Number(p.net_kg), 8300);
  assert.equal(Number(p.total_rp), 8300 * 7650);
  ok(await clerk.from('gate_visits').update({ done_at: new Date().toISOString() }).eq('id', gv.id));
  denied(await clerk.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12000 }));
  denied(await clerk.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 100, rice_kg: 60 }));
  assert.equal(ok(await clerk.from('buyers').select()).length, 0);
  assert.equal(ok(await clerk.from('tax_settings').select()).length, 0);
  // only their own mill
  assert.deepEqual(ok(await clerk.from('my_mills').select('id')).map((r) => r.id), [mill.id]);
  denied(await clerk.from('paddy_purchases').insert({ mill_id: mill2.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  // cannot hand out access
  denied(await clerk.from('memberships').insert({ org_id: org, email: 'friend@test.local', role: 'owner' }));
});

test('the operator records milling results but not purchases', async () => {
  ok(await operator.from('milling_runs').insert({ mill_id: mill.id, farmer_id: farmer.id, paddy_kg: 5000, rice_kg: 3120, broken_kg: 250, bran_kg: 400, husk_kg: 1000, head_rice_pct: 84 }));
  denied(await operator.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  assert.equal(ok(await operator.from('sales').select()).length, 0);
  const m = ok(await operator.from('machines').select().eq('mill_id', mill.id).limit(1).single());
  ok(await operator.from('machines').update({ last_service_on: '2026-12-01' }).eq('id', m.id));
});

test('sales, stock and the locked-record rule', async () => {
  ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 2000, price_per_kg: 12900 }));
  const stock = Object.fromEntries(ok(await owner.from('mill_stock').select().eq('mill_id', mill.id)).map((r) => [r.item, Number(r.kg)]));
  assert.deepEqual(stock, { paddy: 8300 - 5000, rice: 3120 - 2000, broken: 250, bran: 400, husk: 1000 });
  const p = ok(await owner.from('paddy_purchases').select().eq('mill_id', mill.id).single());
  denied(await owner.from('paddy_purchases').update({ gross_kg: 1 }).eq('id', p.id));
  ok(await owner.from('paddy_purchases').update({ paid: true }).eq('id', p.id));
  ok(await owner.from('paddy_purchases').update({ deleted_at: new Date().toISOString() }).eq('id', p.id));
  const after = Object.fromEntries(ok(await owner.from('mill_stock').select().eq('mill_id', mill.id)).map((r) => [r.item, Number(r.kg)]));
  assert.equal(after.paddy, -5000);
  // the clerk cannot hide records
  const p2 = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000 }).select().single());
  const r = await clerk.from('paddy_purchases').update({ deleted_at: new Date().toISOString() }).eq('id', p2.id).select();
  assert.equal((r.data || []).length, 0);
});

test('the accountant reads money and edits tax, but does not record purchases', async () => {
  assert.equal(ok(await accountant.from('sales').select()).length, 1);
  ok(await accountant.from('tax_settings').update({ pph25_monthly: 18400000 }).eq('org_id', org));
  assert.equal(Number(ok(await owner.from('tax_settings').select().eq('org_id', org).single()).pph25_monthly), 18400000);
  denied(await accountant.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
});

test('the viewer reads but changes nothing', async () => {
  assert.ok(ok(await viewer.from('sales').select()).length >= 1);
  denied(await viewer.from('farmers').insert({ mill_id: mill.id, name: 'X' }));
  const r = await viewer.from('tax_settings').update({ pph25_monthly: 1 }).eq('org_id', org).select();
  assert.equal((r.data || []).length, 0);
});

test('someone outside the company sees and changes nothing', async () => {
  for (const t of ['organizations', 'mills', 'farmers', 'paddy_purchases', 'milling_runs', 'sales', 'machines', 'memberships', 'mill_stock', 'audit_log']) {
    const r = await stranger.from(t).select();
    assert.equal((r.data || []).length, 0, t);
  }
  denied(await stranger.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  denied(await stranger.from('mills').insert({ org_id: org, name: 'Fake' }));
  denied(await stranger.from('organizations').insert({ name: 'Fake' }));
  const nobody = as('');
  assert.equal(ok(await nobody.from('mills').select()).length, 0, 'no login reads mills');
  denied(await nobody.rpc('create_org', { p_name: 'x', p_mill_name: 'y' }));
});

test('an email that is not confirmed gets no access, even if it was invited', async () => {
  ok(await owner.from('memberships').insert({ org_id: org, email: mail('unconfirmed'), role: 'manager' }));
  const u = await user('unconfirmed', false);
  for (const t of ['organizations', 'mills', 'farmers', 'paddy_purchases', 'sales', 'memberships']) assert.equal(ok(await u.from(t).select()).length, 0, t);
  denied(await u.from('farmers').insert({ mill_id: mill.id, name: 'X' }));
  denied(await u.rpc('create_org', { p_name: 'x', p_mill_name: 'y' }));
  // the moment the email is confirmed, the invitation works
  ok(await admin.sql('update auth.users set email_verified = true where id = $1', [u.id]));
  assert.equal(ok(await u.from('mills').select()).length, 2);
});

test('an owner cannot remove themselves; other members can be removed', async () => {
  const mine = ok(await owner.from('memberships').select().eq('email', mail('owner')).single());
  const r = await owner.from('memberships').delete().eq('id', mine.id).select();
  assert.equal((r.data || []).length, 0);
  const v = ok(await owner.from('memberships').select().eq('email', mail('viewer')).single());
  assert.equal(ok(await owner.from('memberships').delete().eq('id', v.id).select()).length, 1);
  assert.equal(ok(await viewer.from('sales').select()).length, 0);
});

test('saving the same record twice (offline retry) keeps one copy', async () => {
  const row = { id: crypto.randomUUID(), mill_id: mill.id, farmer_id: farmer.id, gross_kg: 900, moisture_pct: 21, price_per_kg: 7600, created_by: crypto.randomUUID() };
  ok(await clerk.from('paddy_purchases').upsert(row));
  ok(await clerk.from('paddy_purchases').upsert(row));
  const got = ok(await owner.from('paddy_purchases').select().eq('id', row.id));
  assert.equal(got.length, 1);
  assert.equal(got[0].created_by, clerk.id, 'created_by is always the real person');
});

test('bad numbers are refused by the database', async () => {
  denied(await owner.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: -5, moisture_pct: 20, price_per_kg: 7000 }));
  denied(await owner.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 100, moisture_pct: 80, price_per_kg: 7000 }));
  denied(await owner.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 100, rice_kg: 120 }));
  denied(await owner.from('memberships').insert({ org_id: org, email: 'Not An Email', role: 'viewer' }));
  denied(await owner.from('memberships').insert({ org_id: org, email: 'x@test.local', role: 'owner', mill_id: mill.id }));
});

test('a record cannot point at another company\'s farmer or buyer', async () => {
  const other = await user('other-owner');
  const org2 = ok(await startCompany(other, { p_name: 'Lain', p_mill_name: 'Lain' }));
  const { id: mill_id } = ok(await other.from('mills').select('id').eq('org_id', org2).single());
  const f2 = ok(await other.from('farmers').insert({ mill_id, name: 'Orang lain' }).select().single());
  const b2 = ok(await other.from('buyers').insert({ mill_id, name: 'Toko lain' }).select().single());
  denied(await owner.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f2.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  denied(await owner.from('milling_runs').insert({ mill_id: mill.id, farmer_id: f2.id, paddy_kg: 100, rice_kg: 60 }));
  denied(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: b2.id, kg: 10, price_per_kg: 12000 }));
  // and the other owner still sees only their own company
  assert.deepEqual(ok(await other.from('organizations').select('id')).map((o) => o.id), [org2]);
});

test('hiding or paying a record moves its change time, so phones pick it up', async () => {
  const p = ok(await owner.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 50, moisture_pct: 20, price_per_kg: 7000 }).select().single());
  assert.ok(p.updated_at);
  await new Promise((r) => setTimeout(r, 30));
  const q = ok(await owner.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select().single());
  assert.ok(q.updated_at > p.updated_at);
  denied(await owner.from('paddy_purchases').update({ updated_at: '2020-01-01' , price_per_kg: 1 }).eq('id', p.id));
});
