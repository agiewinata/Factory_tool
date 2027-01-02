// Attacks by another company, by staff going beyond their job, and by someone sending junk. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { newPerson, startCompany } from './helpers/as-person.js';
import { day, denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, run, mail, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, farmer, buyer, org2, mill3, farmer2, buyer2, paddy, sale;
before(async () => {
  cast = await twoCompanies('s');
  ({ run, mail, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, farmer, buyer, org2, mill3, farmer2, buyer2, paddy, sale } = cast);
});
after(() => cast?.finish());

// ------------------------------------------------------------ other companies

test('another company cannot read, change or join this company', async () => {
  for (const t of ['organizations', 'mills', 'farmers', 'buyers', 'paddy_purchases', 'sales', 'machines', 'mill_stock', 'tax_settings']) {
    const rows = ok(await rival.from(t).select());
    assert.ok(rows.every((r) => (r.org_id ?? r.id) === org2 || r.mill_id === mill3.id), `${t}: rival saw another company's rows`);
  }
  denied(await rival.from('memberships').insert({ org_id: org, email: mail('rival'), role: 'owner' }));
  denied(await rival.from('mills').insert({ org_id: org, name: 'Fake' }));
  denied(await rival.from('mills').update({ org_id: org2 }).eq('id', mill.id).select());
  denied(await rival.from('organizations').update({ name: 'Hacked' }).eq('id', org).select());
  denied(await paddy(rival));
  // moving its own farmer into this company
  denied(await rival.from('farmers').update({ mill_id: mill.id }).eq('id', farmer2.id).select());
  // reading through a join, a sum or a hidden column
  ok(await paddy(owner));
  assert.deepEqual(ok(await rival.sql('select p.id from paddy_purchases p join farmers f on f.id = p.farmer_id join mills m on m.id = p.mill_id where p.mill_id <> $1', [mill3.id])), []);
  assert.equal(Number(ok(await rival.sql('select count(*) as n, max(price_per_kg) from paddy_purchases where mill_id = $1', [mill.id]))[0].n), 0);
});

test('sending a record with the id of someone else\'s record changes nothing', async () => {
  const p = ok(await paddy(clerk).select().single());
  const theirs = { id: p.id, mill_id: mill3.id, farmer_id: farmer2.id, gross_kg: 99, moisture_pct: 20, price_per_kg: 1 };
  refused(await rival.from('paddy_purchases').insert(theirs), 'the same id used twice', '23505');
  assert.deepEqual(ok(await rival.from('paddy_purchases').upsert(theirs).select()), [], 'a rival got a row back for our id');
  assert.deepEqual(ok(await owner.from('paddy_purchases').select().eq('id', p.id).single()), p);
});

test('records cannot be linked to another company\'s farmer, buyer or truck, also by editing later', async () => {
  const gv = ok(await clerk.from('gate_visits').insert({ mill_id: mill.id, plate: 'E 1 A' }).select().single());
  refused(await clerk.from('gate_visits').update({ farmer_id: farmer2.id }).eq('id', gv.id).select(), 'truck re-linked to a rival farmer');
  const gv2 = ok(await rival.from('gate_visits').insert({ mill_id: mill3.id, plate: 'R 1' }).select().single());
  refused(await owner.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gate_visit_id: gv2.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  refused(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer2.id, kg: 10, price_per_kg: 12000 }));
});

// ------------------------------------------------------------ staff going beyond their job

test('staff cannot give themselves more power', async () => {
  for (const c of [manager, clerk, operator, accountant, viewer]) {
    denied(await c.from('memberships').insert({ org_id: org, email: 'x-' + run + '@test.local', role: 'owner' }));
    denied(await c.from('memberships').update({ role: 'owner', mill_id: null }).eq('org_id', org).select());
    denied(await c.from('organizations').update({ name: 'Mine now' }).eq('id', org).select());
    denied(await c.from('mills').update({ hpp_per_kg: 1 }).eq('id', mill.id).select());
  }
  // the owner cannot change a role either: only remove the person and add them again
  denied(await owner.from('memberships').update({ role: 'owner', mill_id: null }).eq('email', mail('clerk')).select());
  const r = await clerk.from('memberships').select();
  assert.equal(ok(r).length, 1, 'clerk sees the whole team');
});

test('the operator reads the names of buyers with an order, and nothing else about buyers', async () => {
  const [ordered, other, gone, away] = ok(await owner.from('buyers').insert([['Toko Pesan', mill], ['Toko Diam', mill], ['Toko Batal', mill], ['Toko Subang', mill2]].map(([name, at]) => ({ mill_id: at.id, name, phone: '081234567890' }))).select());
  ok(await owner.from('orders').insert([[ordered, mill], [gone, mill], [away, mill2]].map(([b, at]) => ({ mill_id: at.id, buyer_id: b.id, item: 'rice', kg: 100 }))));
  ok(await owner.from('orders').update({ deleted_at: now() }).eq('buyer_id', gone.id));
  const mine = [ordered, other, gone, away].map((b) => b.id), names = async (who) => ok(await who.from('buyer_names').select().in('id', mine).order('name'));
  assert.deepEqual(await names(operator), [{ id: ordered.id, mill_id: mill.id, name: 'Toko Pesan' }, { id: away.id, mill_id: mill2.id, name: 'Toko Subang' }]);
  for (const who of [owner, manager, accountant, viewer]) assert.equal((await names(who)).length, 4);
  for (const who of [clerk, rival]) assert.deepEqual(await names(who), [], 'the buyers of someone who may not see them');
  denied(await operator.from('buyers').select(), 'the operator reads phone numbers of buyers');
  ok(await owner.from('buyers').update({ deleted_at: now() }).eq('id', ordered.id));
  assert.deepEqual((await names(operator)).map((b) => b.name), ['Toko Subang'], 'a hidden buyer is gone here too');
});

test('the gate clerk reads how many kilos of rice their own mill made today, and nothing else of the milling', async () => {
  const before = ok(await clerk.from('rice_today').select()).length, longAgo = new Date(Date.now() - 30 * 3600e3).toISOString();
  const [run, , wrong] = ok(await manager.from('milling_runs').insert([{ rice_kg: 640 }, { rice_kg: 11, created_at: longAgo }, { rice_kg: 22 }, { rice_kg: 33, mill_id: mill2.id }]
    .map((r) => ({ mill_id: mill.id, farmer_id: null, paddy_kg: 1000, broken_pct: 12, created_at: now(), ...r }))).select());
  ok(await manager.from('milling_runs').update({ deleted_at: now() }).eq('id', wrong.id));
  const seen = ok(await clerk.from('rice_today').select());
  assert.deepEqual(Object.keys(seen[0]).sort(), ['created_at', 'mill_id', 'rice_kg'], 'no paddy, yield, quality, farmer or who did it');
  assert.equal(seen.length, before + 1, 'not the older one, the hidden one or the one of the other mill');
  assert.ok(seen.some((r) => Number(r.rice_kg) === Number(run.rice_kg)) && seen.every((r) => r.mill_id === mill.id));
  denied(await clerk.from('milling_runs').select(), 'the clerk reads milling results');
  for (const who of [owner, manager, operator, accountant, viewer, rival]) assert.deepEqual(ok(await who.from('rice_today').select()), [], 'who reads the results themselves gets nothing twice');
});

test('the gate clerk only works on their own mill and cannot fake records', async () => {
  denied(await clerk.from('paddy_purchases').insert({ mill_id: mill2.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  denied(await clerk.from('gate_visits').insert({ mill_id: mill2.id, plate: 'X' }));
  refused(await paddy(clerk, { paid: true }), 'clerk marked a purchase paid');
  refused(await paddy(clerk, { created_at: '2025-01-01T00:00:00Z' }), 'clerk backdated a purchase');
  refused(await paddy(clerk, { created_at: '2030-01-01T00:00:00Z' }), 'clerk dated a purchase in the future');
  refused(await clerk.from('gate_visits').insert({ mill_id: mill.id, plate: 'X', arrived_at: '2025-01-01T00:00:00Z' }), 'clerk backdated a truck');
  const gv = ok(await clerk.from('gate_visits').insert({ mill_id: mill.id, plate: 'E 2 B' }).select().single());
  refused(await clerk.from('gate_visits').update({ plate: 'CHANGED' }).eq('id', gv.id).select(), 'truck plate rewritten');
  refused(await clerk.from('gate_visits').update({ mill_id: mill2.id }).eq('id', gv.id).select(), 'truck moved to another mill');
  refused(await owner.from('gate_visits').update({ created_by: null }).eq('id', gv.id).select(), 'who wrote it was erased');
  const p = ok(await paddy(clerk).select().single());
  denied(await clerk.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select(), 'clerk paid a farmer');
  refused(await owner.from('paddy_purchases').update({ price_per_kg: 1 }).eq('id', p.id).select(), 'price rewritten');
  refused(await owner.from('paddy_purchases').update({ created_at: '2025-01-01' }).eq('id', p.id).select(), 'date rewritten');
});

test('the accountant can mark a sale paid but cannot delete it', async () => {
  const s = ok(await sale(owner).select().single());
  ok(await accountant.from('sales').update({ paid: true }).eq('id', s.id).select().single());
  refused(await accountant.from('sales').update({ deleted_at: now() }).eq('id', s.id).select(), 'accountant deleted a sale');
  denied(await accountant.from('paddy_purchases').update({ paid: true }).eq('mill_id', mill.id).select());
  refused(await accountant.from('tax_settings').update({ org_id: org2 }).eq('org_id', org).select(), 'tax settings moved to another company');
});

test('the operator can only mark a machine serviced, not rename or move it', async () => {
  const m = ok(await operator.from('machines').select().eq('mill_id', mill.id).limit(1).single());
  ok(await operator.from('machines').update({ last_service_on: day() }).eq('id', m.id).select().single());
  refused(await operator.from('machines').update({ name: 'Renamed' }).eq('id', m.id).select(), 'operator renamed a machine');
  refused(await operator.from('machines').update({ service_every_days: 3650 }).eq('id', m.id).select(), 'operator stretched the service time');
  refused(await operator.from('machines').update({ deleted_at: now() }).eq('id', m.id).select(), 'operator removed a machine');
  refused(await operator.from('machines').update({ last_service_on: '2099-01-01' }).eq('id', m.id).select(), 'service dated in the future');
  refused(await owner.from('machines').update({ mill_id: mill3.id }).eq('id', m.id).select());
});

test('the viewer and the operator cannot see what they should not', async () => {
  denied(await operator.from('sales').select(), 'operator sees sales');
  denied(await operator.from('buyers').select(), 'operator sees buyers');
  denied(await clerk.from('milling_runs').select(), 'clerk sees milling results');
  // the viewer sees these rows, but hides none of them
  ok(await paddy(owner));
  ok(await sale(owner));
  for (const t of ['farmers', 'buyers', 'sales', 'paddy_purchases', 'machines']) {
    assert.ok(ok(await viewer.from(t).select()).length > 0, `the viewer cannot read ${t}`);
    assert.deepEqual(ok(await viewer.from(t).update({ deleted_at: now() }).select()), [], `the viewer hid ${t}`);
  }
  assert.deepEqual(ok(await viewer.from('tax_settings').update({ pph25_monthly: 1 }).select()), []);
});

// ------------------------------------------------------------ junk and floods

test('huge or broken text is refused', async () => {
  const big = 'x'.repeat(5000);
  refused(await owner.from('farmers').insert({ mill_id: mill.id, name: 'Pak A', village: big }), 'huge village');
  refused(await owner.from('farmers').insert({ mill_id: mill.id, name: 'Pak A', phone: big }), 'huge phone');
  refused(await owner.from('buyers').insert({ mill_id: mill.id, name: 'Toko', phone: big }), 'huge buyer phone');
  refused(await owner.from('stock_adjustments').insert({ mill_id: mill.id, item: 'rice', kg: 5, note: big }), 'huge note');
  refused(await owner.from('farmers').insert({ mill_id: mill.id, name: '   ' }), 'blank name');
  refused(await owner.from('farmers').insert({ mill_id: mill.id, name: 'Pak\u0000Nul' }), 'name with a hidden null');
});

test('one account cannot flood the system with companies, mills or staff', async () => {
  const spam = await newPerson(mail('spam'));
  ok(await startCompany(spam, { p_name: 'S0', p_mill_name: 'M' }));
  // seven more at the same moment: only four fit
  const more = await Promise.all(Array.from({ length: 7 }, (_, i) => spam.rpc('create_org', { p_name: 'S' + i, p_mill_name: 'M' })));
  assert.equal(more.filter((r) => !r.error).length, 4);
  refused(await spam.rpc('create_org', { p_name: 'S6', p_mill_name: 'M' }), 'sixth company');
  const o = ok(await spam.from('organizations').select('id').limit(1).single()).id;
  const mills = (n) => Array.from({ length: n }, (_, i) => ({ org_id: o, name: 'M' + i }));
  refused(await spam.from('mills').insert(mills(60)), '60 mills in one company');
  ok(await spam.from('mills').insert(mills(47)));
  // 48 mills now, and eight more at the same moment: only two fit
  assert.equal((await Promise.all(mills(8).map((m) => spam.from('mills').insert(m)))).filter((r) => !r.error).length, 2);
  const at = ok(await spam.from('mills').select('id').limit(1).single()).id;
  const toko = ok(await spam.from('buyers').insert({ mill_id: at, name: 'Toko' }).select().single()).id;
  refused(await spam.from('machines').insert(Array.from({ length: 101 }, () => ({ mill_id: at, name: 'Mesin' }))), '101 machines at one mill', 'P0001');
  refused(await spam.from('orders').insert(Array.from({ length: 501 }, () => ({ mill_id: at, buyer_id: toko, kg: 1 }))), '501 open orders at one mill', 'P0001');
  const staff = Array.from({ length: 300 }, (_, i) => ({ org_id: o, email: `s${i}-${run}@test.local`, role: 'viewer' }));
  refused(await spam.from('memberships').insert(staff), '300 staff in one company');
  refused(await spam.rpc('create_org', { p_name: 'x'.repeat(500), p_mill_name: 'M' }));
});
