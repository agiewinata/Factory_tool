// Attacks on the database, the way a stranger, a nosy staff member or another company would try them.
// Every test here must end with the attack failing. Run `npm run db:start` first, then `npm run test:attack`.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { totp } from './totp.js';

const st = JSON.parse(execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const URL = st.API_URL, ANON = st.ANON_KEY, SERVICE = st.SERVICE_ROLE_KEY;
const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
const run = 'atk' + Date.now().toString(36);
const mail = (who) => `${who}-${run}@test.local`;
const PW = 'test-password-123';
const fresh = () => createClient(URL, ANON, { auth: { persistSession: false } });

async function user(who) {
  const { error } = await admin.auth.admin.createUser({ email: mail(who), password: PW, email_confirm: true });
  assert.ifError(error);
  const c = fresh();
  assert.ifError((await c.auth.signInWithPassword({ email: mail(who), password: PW })).error);
  return c;
}
const ok = (r) => { assert.ifError(r.error); return r.data; };
const denied = (r, what = 'expected the database to refuse this') => assert.ok(r.error || (Array.isArray(r.data) && r.data.length === 0), what);
const refused = (r, what = 'expected an error') => { assert.ok(r.error, what); if (process.env.SHOW) console.log('   refused:', what, '->', r.error.code, r.error.message); };
const rest = (path, init = {}, token = ANON) => fetch(`${URL}/rest/v1/${path}`, { ...init, headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });

let owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, farmer, buyer, org2, farmer2, buyer2, mill3;

const allowNewCompanies = async (on) => assert.ifError((await admin.from('app_settings').update({ anyone_can_create_company: on }).eq('id', true)).error);

before(async () => {
  await allowNewCompanies(true); // these tests make several companies; one test below checks the switch
  owner = await user('owner');
  org = ok(await owner.rpc('create_org', { p_name: 'PB Winata', p_mill_name: 'Indramayu', p_capacity: 60 }));
  mill = ok(await owner.from('mills').select().eq('org_id', org).single());
  mill2 = ok(await owner.from('mills').insert({ org_id: org, name: 'Subang', capacity_t_day: 40 }).select().single());
  for (const [who, role, m] of [['manager', 'manager', null], ['clerk', 'clerk', mill.id], ['operator', 'operator', null], ['accountant', 'accountant', null], ['viewer', 'viewer', null]]) {
    ok(await owner.from('memberships').insert({ org_id: org, email: mail(who), role, mill_id: m }));
  }
  [manager, clerk, operator, accountant, viewer, rival] = await Promise.all(['manager', 'clerk', 'operator', 'accountant', 'viewer', 'rival'].map((w) => user(w)));
  farmer = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Darto' }).select().single());
  buyer = ok(await owner.from('buyers').insert({ org_id: org, name: 'CV Beras Makmur' }).select().single());
  org2 = ok(await rival.rpc('create_org', { p_name: 'Saingan', p_mill_name: 'Saingan' }));
  mill3 = ok(await rival.from('mills').select().eq('org_id', org2).single());
  farmer2 = ok(await rival.from('farmers').insert({ org_id: org2, name: 'Petani saingan' }).select().single());
  buyer2 = ok(await rival.from('buyers').insert({ org_id: org2, name: 'Toko saingan' }).select().single());
});

// ------------------------------------------------------------ outsiders with no login

test('with no login, nothing can be read, written or called', async () => {
  const anon = fresh();
  for (const t of ['organizations', 'mills', 'memberships', 'farmers', 'buyers', 'gate_visits', 'paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments', 'machines', 'tax_settings', 'audit_log', 'mill_stock', 'permits', 'monthly_turnover']) {
    denied(await anon.from(t).select(), `${t} readable with no login`);
  }
  refused(await anon.from('farmers').insert({ org_id: org, name: 'x' }));
  refused(await anon.from('organizations').insert({ name: 'x' }));
  const calls = {
    create_org: { p_name: 'x', p_mill_name: 'y' }, my_email: {}, has_org_role: { p_org: org, p_roles: ['owner'] },
    has_mill_role: { p_mill: mill.id, p_roles: ['owner'] }, can_see_mill: { p_org: org, p_mill: mill.id }, is_org_owner: { p_org: org },
    my_org_ids: { p_roles: ['owner'] }, my_mill_ids: { p_roles: ['owner'] }, from_app: {},
  };
  for (const [fn, args] of Object.entries(calls)) {
    const r = await anon.rpc(fn, args);
    refused(r, `${fn} callable with no login`);
    assert.notEqual(r.error.code, 'PGRST202', `${fn}: wrong test call`);
    // and the same call made by a signed-in person only ever answers about themselves
    if (fn !== 'create_org') assert.ok(!(await rival.rpc(fn, args)).error || fn === 'from_app', `${fn} broken for signed-in people`);
  }
  assert.equal(ok(await rival.rpc('has_org_role', { p_org: org, p_roles: ['owner'] })), false);
  for (const fn of ['guard_update', 'guard_insert', 'check_links', 'write_audit', 'limit_rows', 'only_hide_or_pay', 'stamp_created_by', 'touch_updated_at']) {
    refused(await rival.rpc(fn, {}), `${fn} callable`);
  }
});

test('with no login, the list of tables is not handed out', async () => {
  const r = await rest('');
  const body = await r.text();
  assert.ok(!/paddy_purchases|memberships/.test(body), 'the API description lists the tables to anyone');
});

test('a forged or tampered login token is refused', async () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const { data: s } = await owner.auth.getSession();
  const [h, p] = s.session.access_token.split('.');
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  const tokens = [
    `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...payload, role: 'service_role' })}.`,
    `${h}.${b64({ ...payload, role: 'service_role' })}.${s.session.access_token.split('.')[2]}`,
    `${h}.${b64({ ...payload, email: mail('rival') })}.${s.session.access_token.split('.')[2]}`,
  ];
  for (const tk of tokens) {
    const r = await rest('organizations?select=id', {}, tk);
    assert.ok(r.status === 401 || r.status === 403, `tampered token got status ${r.status}`);
  }
});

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
  denied(await rival.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  // moving its own farmer into this company
  denied(await rival.from('farmers').update({ org_id: org }).eq('id', farmer2.id).select());
  // reading through a join
  const j = await rival.from('paddy_purchases').select('*, farmers(*), mills(*)');
  assert.ok((j.data || []).every((r) => r.mill_id === mill3.id));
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
  const r = await clerk.from('memberships').select();
  assert.equal(ok(r).length, 1, 'clerk sees the whole team');
});

test('the gate clerk only works on their own mill and cannot fake records', async () => {
  denied(await clerk.from('paddy_purchases').insert({ mill_id: mill2.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }));
  denied(await clerk.from('gate_visits').insert({ mill_id: mill2.id, plate: 'X' }));
  refused(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000, paid: true }), 'clerk marked a purchase paid');
  refused(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000, created_at: '2025-01-01T00:00:00Z' }), 'clerk backdated a purchase');
  refused(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000, created_at: '2030-01-01T00:00:00Z' }), 'clerk dated a purchase in the future');
  refused(await clerk.from('gate_visits').insert({ mill_id: mill.id, plate: 'X', arrived_at: '2025-01-01T00:00:00Z' }), 'clerk backdated a truck');
  const gv = ok(await clerk.from('gate_visits').insert({ mill_id: mill.id, plate: 'E 2 B' }).select().single());
  refused(await clerk.from('gate_visits').update({ plate: 'CHANGED' }).eq('id', gv.id).select(), 'truck plate rewritten');
  refused(await clerk.from('gate_visits').update({ mill_id: mill2.id }).eq('id', gv.id).select(), 'truck moved to another mill');
  refused(await owner.from('gate_visits').update({ created_by: null }).eq('id', gv.id).select(), 'who wrote it was erased');
  const p = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }).select().single());
  denied(await clerk.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select(), 'clerk paid a farmer');
  refused(await owner.from('paddy_purchases').update({ price_per_kg: 1 }).eq('id', p.id).select(), 'price rewritten');
  refused(await owner.from('paddy_purchases').update({ created_at: '2025-01-01' }).eq('id', p.id).select(), 'date rewritten');
});

test('the accountant can mark a sale paid but cannot delete it', async () => {
  const s = ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12000 }).select().single());
  ok(await accountant.from('sales').update({ paid: true }).eq('id', s.id).select().single());
  refused(await accountant.from('sales').update({ deleted_at: new Date().toISOString() }).eq('id', s.id).select(), 'accountant deleted a sale');
  denied(await accountant.from('paddy_purchases').update({ paid: true }).eq('mill_id', mill.id).select());
  refused(await accountant.from('tax_settings').update({ org_id: org2 }).eq('org_id', org).select(), 'tax settings moved to another company');
});

test('the operator can only mark a machine serviced, not rename or move it', async () => {
  const m = ok(await operator.from('machines').select().eq('mill_id', mill.id).limit(1).single());
  ok(await operator.from('machines').update({ last_service_on: new Date().toISOString().slice(0, 10) }).eq('id', m.id).select().single());
  refused(await operator.from('machines').update({ name: 'Renamed' }).eq('id', m.id).select(), 'operator renamed a machine');
  refused(await operator.from('machines').update({ service_every_days: 3650 }).eq('id', m.id).select(), 'operator stretched the service time');
  refused(await operator.from('machines').update({ deleted_at: new Date().toISOString() }).eq('id', m.id).select(), 'operator removed a machine');
  refused(await operator.from('machines').update({ last_service_on: '2099-01-01' }).eq('id', m.id).select(), 'service dated in the future');
  refused(await owner.from('machines').update({ mill_id: mill3.id }).eq('id', m.id).select());
});

test('the viewer and the operator cannot see what they should not', async () => {
  denied(await operator.from('sales').select(), 'operator sees sales');
  denied(await operator.from('buyers').select(), 'operator sees buyers');
  denied(await clerk.from('milling_runs').select(), 'clerk sees milling results');
  for (const t of ['farmers', 'sales', 'paddy_purchases', 'machines', 'tax_settings']) {
    denied(await viewer.from(t).update({ deleted_at: new Date().toISOString() }).eq(t === 'tax_settings' ? 'org_id' : 'id', t === 'tax_settings' ? org : farmer.id).select());
  }
});

test('nobody can read, change or wipe the change history', async () => {
  for (const c of [owner, manager, accountant, rival]) {
    denied(await c.from('audit_log').select());
    refused(await c.from('audit_log').insert({ table_name: 'x', action: 'x' }));
    denied(await c.from('audit_log').delete().gte('id', 0).select());
  }
  const n = (await admin.from('audit_log').select('id', { count: 'exact', head: true })).count;
  assert.ok(n > 0, 'changes are written down');
});

test('nothing can be deleted for good through the app connection', async () => {
  const p = ok(await owner.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }).select().single());
  for (const t of ['paddy_purchases', 'farmers', 'mills', 'organizations', 'sales', 'machines', 'tax_settings']) {
    const col = t === 'tax_settings' ? 'org_id' : 'id';
    const id = { paddy_purchases: p.id, farmers: farmer.id, mills: mill2.id, organizations: org, sales: p.id, machines: p.id, tax_settings: org }[t];
    denied(await owner.from(t).delete().eq(col, id).select(), `${t} deleted for good`);
  }
  assert.equal(ok(await owner.from('paddy_purchases').select().eq('id', p.id)).length, 1);
});

// ------------------------------------------------------------ junk and floods

test('huge or broken text is refused', async () => {
  const big = 'x'.repeat(5000);
  refused(await owner.from('farmers').insert({ org_id: org, name: 'Pak A', village: big }), 'huge village');
  refused(await owner.from('farmers').insert({ org_id: org, name: 'Pak A', phone: big }), 'huge phone');
  refused(await owner.from('buyers').insert({ org_id: org, name: 'Toko', phone: big }), 'huge buyer phone');
  refused(await owner.from('stock_adjustments').insert({ mill_id: mill.id, item: 'rice', kg: 5, note: big }), 'huge note');
  refused(await owner.from('farmers').insert({ org_id: org, name: '   ' }), 'blank name');
  refused(await owner.from('farmers').insert({ org_id: org, name: 'Pak\u0000Nul' }), 'name with a hidden null');
});

test('one account cannot flood the system with companies, mills or staff', async () => {
  const spam = await user('spam');
  for (let i = 0; i < 5; i++) ok(await spam.rpc('create_org', { p_name: 'S' + i, p_mill_name: 'M' }));
  refused(await spam.rpc('create_org', { p_name: 'S6', p_mill_name: 'M' }), 'sixth company');
  const o = ok(await spam.from('organizations').select('id').limit(1).single()).id;
  const mills = Array.from({ length: 60 }, (_, i) => ({ org_id: o, name: 'M' + i }));
  refused(await spam.from('mills').insert(mills), '60 mills in one company');
  const staff = Array.from({ length: 300 }, (_, i) => ({ org_id: o, email: `s${i}-${run}@test.local`, role: 'viewer' }));
  refused(await spam.from('memberships').insert(staff), '300 staff in one company');
  refused(await spam.rpc('create_org', { p_name: 'x'.repeat(500), p_mill_name: 'M' }));
});

// ------------------------------------------------------------ sign-up and email

test('a stranger who signs up cannot start a company unless the switch allows it', async () => {
  await allowNewCompanies(false);
  try {
    const nobody = await user('nobody');
    const r = await nobody.rpc('create_org', { p_name: 'Mine', p_mill_name: 'M' });
    refused(r, 'a stranger made a company');
    assert.equal(r.error.hint, 'no_new_company');
    ok(await owner.rpc('create_org', { p_name: 'Second', p_mill_name: 'M' })); // an existing owner still can
    denied(await nobody.from('app_settings').select());
    denied(await owner.from('app_settings').update({ anyone_can_create_company: true }).eq('id', true).select());
  } finally { await allowNewCompanies(true); }
});

test('a banned login loses access at once, even with a token it already has', async () => {
  const b = await user('banned');
  ok(await owner.from('memberships').insert({ org_id: org, email: mail('banned'), role: 'viewer' }));
  assert.ok(ok(await b.from('mills').select()).length > 0);
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const u = data.users.find((x) => x.email === mail('banned'));
  assert.ifError((await admin.auth.admin.updateUserById(u.id, { ban_duration: '876000h' })).error);
  denied(await b.from('mills').select(), 'a banned login still reads the mills');
});

test('someone cannot sign up with a staff member\'s email and take their place', async () => {
  const target = mail('invited-cashier');
  ok(await owner.from('memberships').insert({ org_id: org, email: target, role: 'manager' }));
  const thief = fresh();
  const { data } = await thief.auth.signUp({ email: target, password: PW });
  // With email confirmation on, no session comes back until the real owner of the mailbox clicks the link.
  assert.equal(data?.session ?? null, null, 'sign-up gave a session without confirming the email');
  const r = await thief.auth.signInWithPassword({ email: target, password: PW });
  assert.ok(r.error, 'signed in without confirming the email');
});

test('short passwords are refused at sign-up', async () => {
  const r = await fresh().auth.signUp({ email: mail('shortpw'), password: '1234567' });
  assert.ok(r.error, 'a 7-character password was accepted');
});

test('with 2-step login on, a stolen password alone opens nothing', async () => {
  const c = await user('twostep');
  ok(await owner.from('memberships').insert({ org_id: org, email: mail('twostep'), role: 'manager' }));
  const f = ok(await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'test' }));
  ok(await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(f.totp.secret) }));
  assert.ok(ok(await c.from('mills').select()).length > 0, 'with the code, the manager sees the mills');
  // the thief has the password but not the phone
  const thief = fresh();
  ok(await thief.auth.signInWithPassword({ email: mail('twostep'), password: PW }));
  denied(await thief.from('mills').select(), 'password alone reads the mills');
  denied(await thief.from('paddy_purchases').select(), 'password alone reads purchases');
  denied(await thief.from('memberships').select(), 'password alone reads the team');
  refused(await thief.from('farmers').insert({ org_id: org, name: 'Thief' }), 'password alone adds a farmer');
  refused(await thief.rpc('create_org', { p_name: 'T', p_mill_name: 'T' }), 'password alone starts a company');
  refused(await thief.auth.mfa.unenroll({ factorId: f.id }), 'password alone turns 2-step login off');
  // a wrong code does not help either
  const bad = String((Number(totp(f.totp.secret)) + 1) % 1e6).padStart(6, '0');
  refused(await thief.auth.mfa.challengeAndVerify({ factorId: f.id, code: bad }), 'a wrong code was accepted');
  denied(await thief.from('mills').select());
});

// ------------------------------------------------------------ expenses, advances (kasbon), orders

const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

test('advances: owners lend, the clerk takes them off purchases, never more than is owed', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Kasbon' }).select().single());
  refused(await clerk.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 500000 }), 'clerk lent money');
  refused(await accountant.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 500000 }), 'accountant lent money');
  refused(await rival.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 500000 }), 'rival lent money');
  refused(await owner.from('advances').insert({ org_id: org, farmer_id: farmer2.id, amount_rp: 5 }), 'advance to a rival farmer');
  refused(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, mill_id: mill3.id, amount_rp: 5 }), 'advance at a rival mill');
  const a = ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, mill_id: mill.id, amount_rp: 500000 }).select().single());
  assert.equal(ok(await clerk.from('advances').select().eq('farmer_id', f.id)).length, 1, 'the clerk sees the advance');
  denied(await operator.from('advances').select(), 'operator sees advances');
  const buy = (adv) => clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000, advance_rp: adv }).select().single();
  assert.equal(Number(ok(await buy(300000)).advance_rp), 300000);
  assert.equal(Number(ok(await buy(999999)).advance_rp), 200000, 'capped at what is still owed');
  assert.equal(Number(ok(await buy(50000)).advance_rp), 0, 'nothing left to take off');
  refused(await owner.from('advances').update({ deleted_at: new Date().toISOString() }).eq('id', a.id).select(), 'paid-back advance hidden');
  ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 900000 }));
  const small = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000, advance_rp: 80000 }).select().single());
  assert.equal(Number(small.advance_rp), 70000, 'never more than the purchase is worth');
  refused(await clerk.rpc('advance_left', { p_farmer: f.id }), 'internal sum callable');
  // the advance cannot be rewritten or quietly removed once paid back
  refused(await owner.from('advances').update({ amount_rp: 1 }).eq('id', a.id).select(), 'advance amount rewritten');
  const p = ok(await clerk.from('paddy_purchases').select().eq('farmer_id', f.id).gt('advance_rp', 0).limit(1).single());
  refused(await owner.from('paddy_purchases').update({ advance_rp: 0 }).eq('id', p.id).select(), 'advance taken off a purchase rewritten');
});

test('advances: a cash repayment can be no more than what is owed', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Bu Lunas' }).select().single());
  ok(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 100000 }));
  refused(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 100001 }), 'repaid more than owed');
  ok(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 100000 }));
  refused(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 1 }), 'repaid with nothing owed');
  refused(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 0 }), 'zero advance');
  refused(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 10, given_on: '2099-01-01' }), 'advance dated in the future');
});

test('expenses: money people record them, only owners and managers delete, nobody rewrites', async () => {
  const e = ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'diesel', amount_rp: 1250000, spent_on: today() }).select().single());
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
  denied(await accountant.from('expenses').update({ deleted_at: new Date().toISOString() }).eq('id', e.id).select(), 'accountant deleted an expense');
  ok(await owner.from('expenses').update({ deleted_at: new Date().toISOString() }).eq('id', e.id).select().single());
  denied(await owner.from('expenses').delete().eq('id', e.id).select(), 'expense deleted for good');
});

test('orders: owners take them, sales count against them, and nothing else changes', async () => {
  const o = ok(await manager.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'rice', kg: 5000, price_per_kg: 12500, due_on: today() }).select().single());
  refused(await accountant.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 1 }), 'accountant took an order');
  refused(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer2.id, kg: 1 }), 'order for a rival buyer');
  assert.equal(ok(await operator.from('orders').select().eq('id', o.id)).length, 1, 'the operator sees orders');
  denied(await clerk.from('orders').select(), 'clerk sees orders');
  const other = ok(await owner.from('buyers').insert({ org_id: org, name: 'Toko Lain' }).select().single());
  refused(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: other.id, kg: 10, price_per_kg: 12500, order_id: o.id }), 'sale to another buyer counted on the order');
  refused(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'bran', kg: 10, price_per_kg: 3000, order_id: o.id }), 'bran counted on a rice order');
  refused(await owner.from('sales').insert({ mill_id: mill2.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12500, order_id: o.id }), 'another mill counted on the order');
  ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 1000, price_per_kg: 12500, order_id: o.id }));
  refused(await owner.from('orders').update({ kg: 1 }).eq('id', o.id).select(), 'order amount rewritten');
  denied(await accountant.from('orders').update({ closed_at: new Date().toISOString() }).eq('id', o.id).select(), 'accountant closed an order');
  ok(await manager.from('orders').update({ closed_at: new Date().toISOString() }).eq('id', o.id).select().single());
});

test('the advance and order totals only ever show your own company', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Saldo' }).select().single());
  ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 250000 }));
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
  const anon = fresh();
  denied(await anon.from('advance_balance').select());
  denied(await anon.from('order_status').select());
});

// ------------------------------------------------------------ many phones at once, floods, odd dates

test('ten phones taking an advance off purchases at the same moment never take more than is owed', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Serentak' }).select().single());
  ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 250000 }));
  const phones = [clerk, manager, owner, clerk, manager, owner, clerk, manager, owner, clerk];
  const res = await Promise.all(phones.map((c) => c.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000, advance_rp: 100000 }).select().single()));
  const taken = res.reduce((a, r) => a + Number(ok(r).advance_rp), 0);
  assert.equal(taken, 250000, 'exactly what was owed, no more');
  assert.equal(Number(ok(await owner.from('advance_balance').select().eq('farmer_id', f.id).single()).left_rp), 0);
});

test('cash repayments sent at the same moment never pay back more than is owed', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Bu Serentak' }).select().single());
  ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 300000 }));
  const res = await Promise.all(Array.from({ length: 8 }, (_, i) => (i % 2 ? owner : manager).from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 100000 }).select()));
  assert.equal(res.filter((r) => !r.error).length, 3, 'only three of 100,000 fit in 300,000');
  assert.equal(Number(ok(await owner.from('advance_balance').select().eq('farmer_id', f.id).single()).left_rp), 0);
});

test('hiding an advance while a purchase takes it off cannot leave a farmer owing less than zero', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Balapan' }).select().single());
  const a = ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 100000 }).select().single());
  const [hide, buy] = await Promise.all([
    owner.from('advances').update({ deleted_at: new Date().toISOString() }).eq('id', a.id).select(),
    clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000, advance_rp: 100000 }).select().single(),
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
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Banjir' }).select().single());
  const already = ok(await admin.from('advances').select('id', { count: 'exact', head: false }).eq('org_id', org).gte('updated_at', new Date(Date.now() - 864e5).toISOString())).length;
  ok(await manager.from('advances').insert(many(500 - already, () => ({ org_id: org, farmer_id: f.id, amount_rp: 1 }))));
  refused(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 1 }), '501st advance in a day');
  // clean up with the service key so later tests are not blocked by the caps
  ok(await admin.from('expenses').delete().eq('mill_id', mill2.id).eq('amount_rp', 1));
  ok(await admin.from('advances').delete().eq('farmer_id', f.id));
});

test('an order delivery date must be sensible, and a closed order stays closed', async () => {
  const day = (k) => new Date(Date.now() + 7 * 3600000 + k * 864e5).toISOString().slice(0, 10);
  refused(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: '2099-01-01' }), 'order due in 2099');
  refused(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: day(-90) }), 'order due 90 days ago');
  ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: day(365) }));
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, due_on: day(-5) }).select().single());
  ok(await owner.from('orders').update({ closed_at: new Date().toISOString() }).eq('id', o.id).select().single());
  refused(await owner.from('orders').update({ closed_at: null }).eq('id', o.id).select(), 'closed order reopened');
  refused(await owner.from('orders').update({ due_on: day(1) }).eq('id', o.id).select(), 'order date rewritten');
});

test('a sale saved with no signal for an order removed meanwhile is kept, without the order', async () => {
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 100 }).select().single());
  ok(await owner.from('orders').update({ deleted_at: new Date().toISOString() }).eq('id', o.id).select().single());
  const s = ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12000, order_id: o.id }).select().single());
  assert.equal(s.order_id, null);
  // a rival's removed order is not quietly dropped: the link check still refuses it
  const ro = ok(await rival.from('orders').insert({ mill_id: mill3.id, buyer_id: buyer2.id, kg: 100 }).select().single());
  ok(await rival.from('orders').update({ deleted_at: new Date().toISOString() }).eq('id', ro.id).select().single());
  refused(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12000, order_id: ro.id }), 'sale linked to a rival order');
});

test('change times on expenses, advances and orders move by themselves and cannot be faked', async () => {
  const o = ok(await owner.from('orders').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 100, updated_at: '2001-01-01T00:00:00Z' }).select().single());
  assert.ok(Date.parse(o.updated_at) > Date.now() - 60000, 'a faked change time was kept');
  await new Promise((r) => setTimeout(r, 20));
  const c = ok(await owner.from('orders').update({ closed_at: new Date().toISOString() }).eq('id', o.id).select().single());
  assert.ok(Date.parse(c.updated_at) > Date.parse(o.updated_at), 'closing did not move the change time');
  const e = ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'repair', amount_rp: 5 }).select().single());
  refused(await owner.from('expenses').update({ updated_at: '2001-01-01T00:00:00Z', amount_rp: 6 }).eq('id', e.id).select(), 'expense rewritten with a faked change time');
  denied(await rival.from('expenses').select().gte('updated_at', '2000-01-01'), 'rival reads changed expenses');
  denied(await rival.from('advances').select().gte('updated_at', '2000-01-01'), 'rival reads changed advances');
  denied(await rival.from('orders').select().eq('mill_id', mill.id), 'rival reads orders');
});

// ------------------------------------------------------------ keeping the business honest

const setLimit = async (v) => ok(await owner.from('organizations').update({ approve_over_rp: v }).eq('id', org).select().single());

test('approvals: above the owner\'s limit, advances and expenses wait, and only the owner says yes', async () => {
  denied(await manager.from('organizations').update({ approve_over_rp: 1 }).eq('id', org).select(), 'manager changed the approval limit');
  await setLimit(1000000);
  try {
    const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Setuju' }).select().single());
    const big = ok(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 2000000, approved_at: new Date().toISOString(), approved_by: (await manager.auth.getUser()).data.user.id }).select().single());
    assert.equal(big.approved_at, null, 'a big advance went through without the owner');
    const bal = ok(await owner.from('advance_balance').select().eq('farmer_id', f.id));
    assert.ok(!bal.length || Number(bal[0].left_rp) === 0, 'a waiting advance already counts');
    const p = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000, advance_rp: 100000 }).select().single());
    assert.equal(Number(p.advance_rp), 0, 'a waiting advance was taken off a purchase');
    refused(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, kind: 'repay', amount_rp: 1 }), 'repaid an advance that is still waiting');
    refused(await manager.from('advances').update({ approved_at: new Date().toISOString() }).eq('id', big.id).select(), 'manager approved their own advance');
    denied(await accountant.from('advances').update({ approved_at: new Date().toISOString() }).eq('id', big.id).select(), 'accountant approved an advance');
    const yes = ok(await owner.from('advances').update({ approved_at: '2001-01-01T00:00:00Z' }).eq('id', big.id).select().single());
    assert.ok(Date.parse(yes.approved_at) > Date.now() - 60000, 'the approval time was faked');
    assert.equal(yes.approved_by, (await owner.auth.getUser()).data.user.id);
    assert.equal(Number(ok(await owner.from('advance_balance').select().eq('farmer_id', f.id).single()).left_rp), 2000000);
    refused(await owner.from('advances').update({ approved_at: null }).eq('id', big.id).select(), 'approval taken back quietly');
    const small = ok(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 1000000 }).select().single());
    assert.ok(small.approved_at, 'an advance at the limit had to wait');
    const own = ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 5000000 }).select().single());
    assert.ok(own.approved_at, 'the owner\'s own advance had to wait');
    // saying no: the owner hides it, and it never counts
    const no = ok(await manager.from('advances').insert({ org_id: org, farmer_id: f.id, amount_rp: 3000000 }).select().single());
    ok(await owner.from('advances').update({ deleted_at: new Date().toISOString() }).eq('id', no.id).select().single());
    refused(await owner.from('advances').update({ approved_at: new Date().toISOString() }).eq('id', no.id).select(), 'a refused advance approved later');
    const e = ok(await accountant.from('expenses').insert({ mill_id: mill.id, kind: 'repair', amount_rp: 1500000 }).select().single());
    assert.equal(e.approved_at, null, 'a big expense went through without the owner');
    refused(await manager.from('expenses').update({ approved_at: new Date().toISOString() }).eq('id', e.id).select(), 'manager approved an expense');
    ok(await owner.from('expenses').update({ approved_at: new Date().toISOString() }).eq('id', e.id).select().single());
  } finally { await setLimit(null); }
});

test('approvals: paying a farmer above the limit needs the owner\'s yes first', async () => {
  await setLimit(500000);
  try {
    const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Bayar Besar' }).select().single());
    const p = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 1000, moisture_pct: 20, price_per_kg: 7000 }).select().single());
    const r = await manager.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select();
    refused(r, 'manager paid a big purchase without the owner');
    assert.equal(r.error.hint, 'needs_ok');
    refused(await manager.from('paddy_purchases').update({ pay_ok_at: new Date().toISOString() }).eq('id', p.id).select(), 'manager approved the payment');
    refused(await manager.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 1000, moisture_pct: 20, price_per_kg: 7000, paid: true }), 'manager recorded a big purchase as paid');
    ok(await owner.from('paddy_purchases').update({ pay_ok_at: new Date().toISOString() }).eq('id', p.id).select().single());
    const paid = ok(await manager.from('paddy_purchases').update({ paid: true }).eq('id', p.id).select().single());
    assert.ok(paid.paid && paid.pay_ok_by && paid.paid_at);
    refused(await owner.from('paddy_purchases').update({ pay_ok_at: null }).eq('id', p.id).select(), 'approval taken back');
    const small = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }).select().single());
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
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Kas' }).select().single());
  ok(await owner.from('sales').insert({ mill_id: m.id, buyer_id: buyer.id, kg: 100, price_per_kg: 3000, paid: true })); // +300,000
  const p = ok(await owner.from('paddy_purchases').insert({ mill_id: m.id, farmer_id: f.id, gross_kg: 50, moisture_pct: 20, price_per_kg: 6000 }).select().single());
  ok(await owner.from('paddy_purchases').update({ paid: true }).eq('id', p.id)); // -300,000
  ok(await accountant.from('expenses').insert({ mill_id: m.id, kind: 'diesel', amount_rp: 50000 })); // -50,000
  ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, mill_id: m.id, amount_rp: 100000 })); // -100,000
  ok(await owner.from('advances').insert({ org_id: org, farmer_id: f.id, mill_id: m.id, kind: 'repay', amount_rp: 20000 })); // +20,000
  const second = ok(await manager.from('cash_counts').insert({ mill_id: m.id, counted_rp: 850000, expected_rp: 850000, created_at: '2001-01-01T00:00:00Z' }).select().single());
  assert.equal(Number(second.expected_rp), 870000, 'expected cash');
  assert.deepEqual(second.parts, { opening: 1000000, sales: 300000, repaid: 20000, paddy: 300000, expenses: 50000, advances: 100000 });
  assert.ok(Date.parse(second.created_at) > Date.now() - 60000, 'count time faked');
  refused(await clerk.from('cash_counts').insert({ mill_id: mill.id, counted_rp: 1 }), 'clerk counted cash');
  refused(await operator.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1 }), 'operator counted cash');
  refused(await rival.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1 }), 'rival counted cash');
  denied(await clerk.from('cash_counts').select(), 'clerk reads cash counts');
  denied(await viewer.from('cash_counts').select(), 'viewer reads cash counts');
  denied(await rival.from('cash_counts').select().eq('mill_id', m.id), 'rival reads cash counts');
  refused(await owner.from('cash_counts').update({ counted_rp: 870000 }).eq('id', second.id).select(), 'cash count rewritten');
  refused(await owner.from('cash_counts').update({ expected_rp: 850000 }).eq('id', second.id).select(), 'expected cash rewritten');
  denied(await manager.from('cash_counts').update({ deleted_at: new Date().toISOString() }).eq('id', second.id).select(), 'manager hid a short count');
  ok(await owner.from('cash_counts').update({ deleted_at: new Date().toISOString() }).eq('id', second.id).select().single());
  denied(await owner.from('cash_counts').delete().eq('id', first.id).select(), 'cash count deleted for good');
  refused(await accountant.from('cash_counts').insert({ mill_id: m.id, counted_rp: -5 }), 'negative cash');
  // one login cannot flood cash counts either (50 a day per mill)
  ok(await accountant.from('cash_counts').insert(Array.from({ length: 48 }, () => ({ mill_id: m.id, counted_rp: 1 }))));
  refused(await accountant.from('cash_counts').insert({ mill_id: m.id, counted_rp: 1 }), '51st cash count in a day');
  ok(await admin.from('mills').delete().eq('id', m.id));
});

const jpeg = (size = 2000) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(size).fill(1), 0xff, 0xd9])], { type: 'image/jpeg' });
const put = (c, path, body = jpeg(), type = 'image/jpeg') => c.storage.from('scale').upload(path, body, { contentType: type });

test('scale photos: only your own mill, never swapped, never read by outsiders', async () => {
  const id = crypto.randomUUID();
  const path = `${mill.id}/${id}.jpg`;
  assert.ifError((await put(clerk, path)).error);
  assert.ok((await put(clerk, path)).error, 'photo replaced');
  assert.ok((await clerk.storage.from('scale').upload(path, jpeg(), { contentType: 'image/jpeg', upsert: true })).error, 'photo replaced with upsert');
  assert.ok((await put(clerk, `${mill2.id}/${crypto.randomUUID()}.jpg`)).error, 'clerk sent a photo to another mill');
  assert.ok((await put(rival, `${mill.id}/${crypto.randomUUID()}.jpg`)).error, 'rival sent a photo');
  assert.ok((await put(operator, `${mill.id}/${crypto.randomUUID()}.jpg`)).error, 'operator sent a photo');
  assert.ok((await put(clerk, `${mill.id}/../${mill3.id}/${crypto.randomUUID()}.jpg`)).error, 'path trick');
  assert.ok((await put(clerk, `${mill.id}/${crypto.randomUUID()}.html`, new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'text/html')).error, 'a web page sent as a photo');
  assert.ok((await put(clerk, `${mill.id}/${crypto.randomUUID()}.jpg`, jpeg(500000))).error, 'a huge photo');
  assert.ifError((await viewer.storage.from('scale').download(path)).error);
  assert.ok((await rival.storage.from('scale').download(path)).error, 'rival read a photo');
  assert.ok((await operator.storage.from('scale').download(path)).error, 'operator read a photo');
  assert.ok((await fresh().storage.from('scale').download(path)).error, 'photo read with no login');
  assert.ok((await fresh().storage.from('scale').getPublicUrl(path)) && (await fetch(fresh().storage.from('scale').getPublicUrl(path).data.publicUrl)).status >= 400, 'photo public');
  const rm = await owner.storage.from('scale').remove([path]);
  assert.ok(rm.error || !rm.data.length, 'photo removed');
  assert.ifError((await viewer.storage.from('scale').download(path)).error);
  assert.ok((await owner.storage.from('scale').move(path, `${mill.id}/${crypto.randomUUID()}.jpg`)).error, 'photo moved');
  const listing = await rival.storage.from('scale').list(mill.id);
  assert.ok(listing.error || !listing.data.length, 'rival listed photos');
  // the purchase must point at its own photo, which must be there
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Foto' }).select().single());
  const buy = (extra) => clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 100, moisture_pct: 20, price_per_kg: 7000, ...extra }).select().single();
  ok(await buy({ id, photo: path }));
  refused(await buy({ id: crypto.randomUUID(), photo: path }), 'purchase pointing at another purchase\'s photo');
  const noPic = crypto.randomUUID();
  refused(await buy({ id: noPic, photo: `${mill.id}/${noPic}.jpg` }), 'purchase pointing at a photo that was never sent');
  refused(await owner.from('paddy_purchases').update({ photo: null }).eq('id', id).select(), 'photo taken off a purchase');
  // a mill can require the photo; only the owner switches it
  denied(await manager.from('mills').update({ need_photo: true }).eq('id', mill.id).select(), 'manager switched the photo rule');
  ok(await owner.from('mills').update({ need_photo: true }).eq('id', mill.id).select().single());
  try {
    const r = await buy({});
    refused(r, 'purchase without a photo where one is required');
    assert.equal(r.error.hint, 'need_photo');
  } finally { ok(await owner.from('mills').update({ need_photo: false }).eq('id', mill.id).select().single()); }
});

test('who changed what: only the owner sees it, and never phone numbers or villages', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Jejak', phone: '081234567890', village: 'Desa Rahasia' }).select().single());
  const p = ok(await clerk.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 77, moisture_pct: 20, price_per_kg: 7000 }).select().single());
  ok(await manager.from('paddy_purchases').update({ deleted_at: new Date().toISOString() }).eq('id', p.id).select().single());
  const rows = ok(await owner.from('activity').select().eq('row_id', p.id).order('at'));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].email, mail('clerk'));
  assert.equal(rows[1].email, mail('manager'));
  assert.deepEqual(rows[1].changed, ['deleted_at']);
  assert.equal(Number(rows[0].fields.gross_kg), 77);
  const fr = ok(await owner.from('activity').select().eq('row_id', f.id));
  assert.ok(fr.length && !JSON.stringify(fr).includes('0812345') && !JSON.stringify(fr).includes('Rahasia'), 'phone or village shown');
  for (const c of [manager, accountant, clerk, viewer, operator, rival, fresh()]) denied(await c.from('activity').select().eq('row_id', p.id), 'someone other than the owner read the change history');
  denied(await rival.from('activity').select().eq('org_id', org), 'rival reads change history');
  // staff names: the owner, manager and accountant see them; others do not
  assert.ok(ok(await manager.from('org_people').select().eq('org_id', org)).some((x) => x.email === mail('clerk')));
  for (const c of [clerk, viewer, operator, rival, fresh()]) denied(await c.from('org_people').select().eq('org_id', org), 'staff list leaked');
  refused(await owner.from('audit_log').select(), 'raw change history readable');
});

// ------------------------------------------------------------ permits and tax

test('permits: only owner and manager add or hide them, never edited, never another company\'s', async () => {
  const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  const a = ok(await owner.from('permits').insert({ org_id: org, kind: 'nib', name: 'NIB' }).select().single());
  const b = ok(await manager.from('permits').insert({ org_id: org, mill_id: mill.id, kind: 'scale', name: 'Tera ulang', expires_on: day(30) }).select().single());
  for (const c of [clerk, operator, accountant, viewer, rival]) refused(await c.from('permits').insert({ org_id: org, kind: 'other', name: 'x' }).select(), 'a permit added by someone who may not');
  // reading: accountant and viewer yes; clerk, operator, rival, no login: no
  for (const c of [accountant, viewer]) assert.equal(ok(await c.from('permits').select('id').in('id', [a.id, b.id])).length, 2);
  for (const c of [clerk, operator, rival, fresh()]) denied(await c.from('permits').select('id').in('id', [a.id, b.id]), 'permits read by someone who may not');
  // another company's mill, or a permit put into another company
  refused(await rival.from('permits').insert({ org_id: org2, mill_id: mill.id, kind: 'other', name: 'x' }).select(), 'rival permit on our mill');
  refused(await owner.from('permits').insert({ org_id: org, mill_id: mill3.id, kind: 'other', name: 'x' }).select(), 'our permit on the rival mill');
  refused(await owner.from('permits').insert({ org_id: org2, kind: 'other', name: 'x' }).select(), 'permit put into the rival company');
  // never edited: name, date, number, mill, company
  for (const ch of [{ name: 'Palsu' }, { expires_on: day(900) }, { number: '999' }, { mill_id: mill2.id }, { org_id: org2 }, { created_by: null }]) {
    refused(await owner.from('permits').update(ch).eq('id', b.id).select(), `permit changed: ${Object.keys(ch)}`);
  }
  // a faked time is replaced by the server's
  const c2 = ok(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'Lama', created_at: '2020-01-01T00:00:00Z' }).select().single());
  assert.ok(Date.parse(c2.created_at) > Date.now() - 600000, 'created_at was faked');
  // bad values
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'x'.repeat(81) }).select(), 'name too long');
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'NIB\u202eevil' }).select(), 'hidden direction characters');
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'x', number: '1'.repeat(61) }).select(), 'number too long');
  refused(await owner.from('permits').insert({ org_id: org, kind: 'nope', name: 'x' }).select(), 'unknown kind');
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'x', issued_on: day(10), expires_on: day(5) }).select(), 'ends before it starts');
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'x', expires_on: '3000-01-01' }).select(), 'year 3000');
  // hiding: viewer, accountant and rival cannot; manager can; a hidden one stays hidden; never deleted
  for (const c of [viewer, accountant, clerk, rival]) denied(await c.from('permits').update({ deleted_at: new Date().toISOString() }).eq('id', b.id).select(), 'permit hidden by someone who may not');
  ok(await manager.from('permits').update({ deleted_at: new Date().toISOString() }).eq('id', b.id).select().single());
  refused(await owner.from('permits').update({ deleted_at: null }).eq('id', b.id).select(), 'hidden permit brought back');
  denied(await owner.from('permits').delete().eq('id', a.id).select(), 'permit deleted for good');
  assert.equal(ok(await admin.from('permits').select('id').eq('id', a.id)).length, 1);
});

test('permits: one login cannot flood a company with them', async () => {
  const have = ok(await admin.from('permits').select('id').eq('org_id', org).is('deleted_at', null)).length;
  ok(await admin.from('permits').insert(Array.from({ length: 299 - have }, (_, i) => ({ org_id: org, kind: 'other', name: 'Isi ' + i }))));
  ok(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'Ke-300' }).select().single());
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'Ke-301' }).select(), 'more than 300 permits');
  ok(await admin.from('permits').update({ deleted_at: new Date().toISOString() }).eq('org_id', org).like('name', 'Isi %'));
});

test('tax details: only the owner and accountant set them, and only sensible values', async () => {
  ok(await accountant.from('tax_settings').update({ entity: 'cv', registered_on: '2021-05-01', regime: 'final05', prior_year: 2026, prior_turnover_rp: 1000 }).eq('org_id', org).select().single());
  for (const c of [manager, viewer, clerk, operator, rival]) denied(await c.from('tax_settings').update({ entity: 'person' }).eq('org_id', org).select(), 'tax details changed by someone who may not');
  for (const bad of [{ entity: 'bank' }, { regime: 'none' }, { prior_turnover_rp: -1 }, { prior_year: 1800 }, { registered_on: '1900-01-01' }, { pph21_monthly: 1e15 }]) {
    refused(await owner.from('tax_settings').update(bad).eq('org_id', org).select(), `bad tax value ${JSON.stringify(bad)}`);
  }
  ok(await owner.from('tax_settings').update({ entity: 'person', regime: 'final05', registered_on: null, prior_turnover_rp: 0 }).eq('org_id', org).select().single());
});

test('sales per month: counted by the server, hidden sales left out, only for people who see sales', async () => {
  const month = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  const before = ok(await owner.from('monthly_turnover').select().eq('org_id', org).eq('month', month))[0];
  const s1 = ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'rice', kg: 100, price_per_kg: 12000 }).select().single());
  const s2 = ok(await owner.from('sales').insert({ mill_id: mill2.id, buyer_id: buyer.id, item: 'bran', kg: 10, price_per_kg: 3000 }).select().single());
  ok(await owner.from('sales').update({ deleted_at: new Date().toISOString() }).eq('id', ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'rice', kg: 999, price_per_kg: 9999 }).select().single()).id).select());
  const after = ok(await owner.from('monthly_turnover').select().eq('org_id', org).eq('month', month))[0];
  assert.equal(Number(after.total_rp) - Number(before?.total_rp || 0), Number(s1.total_rp) + Number(s2.total_rp));
  assert.equal(Number(after.other_rp) - Number(before?.other_rp || 0), Number(s2.total_rp));
  for (const c of [accountant, viewer, manager]) assert.deepEqual(ok(await c.from('monthly_turnover').select().eq('org_id', org).eq('month', month))[0], after);
  for (const c of [clerk, operator, rival, fresh()]) denied(await c.from('monthly_turnover').select().eq('org_id', org), 'sales totals leaked');
  refused(await owner.from('monthly_turnover').insert({ org_id: org, month, total_rp: 1 }), 'sales totals written');
});
