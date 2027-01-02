// Attacks on the database, the way a stranger, a nosy staff member or another company would try them if they
// got past the API. Every attack must fail. This file: strangers, and what the app may do at all. The other
// attack-*.test.js files: staff and rivals, money, approvals and cash, photos and papers.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { admin, as, newPerson, startCompany } from './helpers/as-person.js';
import { denied, ok, refused, twoCompanies } from './helpers/two-companies.js';

const TABLES = ['organizations', 'mills', 'memberships', 'farmers', 'buyers', 'machines', 'tax_settings', 'permits', 'gate_visits', 'paddy_purchases', 'milling_runs', 'orders', 'sales', 'stock_adjustments', 'expenses', 'advances', 'cash_counts', 'notices', 'files', 'file_data',
  'toll_owners', 'toll_terms', 'toll_lots', 'toll_runs', 'toll_outs', 'toll_fees', 'quality_sheets', 'devices', 'readings', 'drying_loads', 'plantings', 'debts', 'imports'];
const VIEWS = ['mill_stock', 'advance_balance', 'order_status', 'monthly_turnover', 'activity', 'org_people', 'buyer_names', 'rice_today', 'my_mills', 'my_farmers', 'my_orders', 'my_toll_owners', 'toll_results'];
const nobody = as('');

let cast, mail, owner, manager, clerk, accountant, viewer, rival, org, mill, farmer, org2, mill3, farmer2, paddy;
before(async () => {
  cast = await twoCompanies('a');
  ({ mail, owner, manager, clerk, accountant, viewer, rival, org, mill, farmer, org2, mill3, farmer2, paddy } = cast);
});
after(() => cast?.finish());

/** This person reads no row anywhere, adds nothing and starts nothing. */
async function seesNothing(who, what) {
  for (const t of [...TABLES, ...VIEWS, 'scale_photos']) assert.deepEqual(ok(await who.from(t).select()), [], `${what} reads ${t}`);
  refused(await who.from('farmers').insert({ mill_id: mill.id, name: 'X' }), `${what} adds a farmer`, '42501');
  refused(await paddy(who), `${what} adds a purchase`, '42501');
  denied(await who.from('farmers').update({ name: 'X' }).eq('id', farmer.id).select(), `${what} changes a farmer`);
}

// ------------------------------------------------------------ people the database does not know

test('without a person, or with one the database does not know, nothing can be read, written or called', async () => {
  for (const who of [nobody, as(crypto.randomUUID())]) {
    for (const t of [...TABLES, ...VIEWS]) assert.deepEqual(ok(await who.from(t).select()), [], `${t} readable with no login`);
    refused(await who.from('farmers').insert({ mill_id: mill.id, name: 'x' }), 'farmer added with no login', '42501');
    refused(await who.from('organizations').insert({ name: 'x' }), 'company added with no login', '42501');
    refused(await paddy(who), 'purchase added with no login', '42501');
    denied(await who.from('farmers').update({ name: 'x' }).eq('id', farmer.id).select());
    denied(await who.from('memberships').delete().eq('org_id', org).select());
    refused(await who.rpc('create_org', { p_name: 'x', p_mill_name: 'y' }), 'company started with no login', '42501');
    assert.equal(ok(await who.rpc('my_email')), null);
    assert.equal(ok(await who.rpc('has_org_role', { p_org: org, p_roles: ['owner'] })), false);
    assert.equal(ok(await who.rpc('has_mill_role', { p_mill: mill.id, p_roles: ['owner'] })), false);
    assert.equal(ok(await who.rpc('can_see_mill', { p_org: org, p_mill: mill.id })), false);
    assert.equal(ok(await who.rpc('is_org_owner', { p_org: org })), false);
    for (const fn of ['my_org_ids', 'my_whole_org_ids', 'my_mill_ids']) assert.deepEqual(ok(await who.sql(`select public.${fn}(enum_range(null::public.role_t))`)), []);
  }
  refused(await as('not an id').from('mills').select(), 'a person that is not an id', '22P02');
});

test('the helper functions only ever answer about the person asking', async () => {
  assert.equal(ok(await rival.rpc('has_org_role', { p_org: org, p_roles: ['owner'] })), false);
  assert.equal(ok(await rival.rpc('has_mill_role', { p_mill: mill.id, p_roles: ['owner'] })), false);
  assert.equal(ok(await rival.rpc('can_see_mill', { p_org: org, p_mill: mill.id })), false);
  assert.equal(ok(await rival.rpc('is_org_owner', { p_org: org })), false);
  assert.equal(ok(await rival.rpc('is_org_owner', { p_org: org2 })), true);
  assert.equal(ok(await rival.rpc('my_email')), mail('rival'));
  assert.deepEqual(ok(await rival.sql(`select public.my_mill_ids('{owner}') as id`)), [{ id: mill3.id }]);
  for (const fn of ['guard_update', 'guard_insert', 'check_links', 'write_audit', 'limit_rows', 'only_hide_or_pay', 'stamp_created_by', 'touch_updated_at', 'money_stamp', 'cash_expected', 'check_photo', 'stamp_sent', 'guard_notice', 'check_file', 'guard_file',
    'limit_day', 'guard_unpay', 'limit_photos', 'next_code', 'start_lot', 'lock_lot', 'guard_lot', 'settle_lot', 'guard_device', 'check_weight', 'guard_drying', 'guard_planting', 'guard_debt', 'guard_buyer', 'check_credit', 'check_import', 'undo_import']) {
    refused(await rival.rpc(fn), `${fn} callable`, '42501');
  }
  refused(await rival.rpc('advance_left', { p_farmer: farmer2.id }), 'internal sum callable', '42501');
});

test('someone who signs up with a staff member\'s email, but cannot confirm it, gets nothing', async () => {
  const thief = await newPerson(mail('invited-cashier'), false);
  ok(await owner.from('memberships').insert({ org_id: org, email: thief.email, role: 'manager' }));
  await seesNothing(thief, 'an unconfirmed email');
  // a look-alike of the owner's email is another person
  const other = await newPerson(mail('owner').replace('owner', 'ovvner'));
  await seesNothing(other, 'a look-alike');
});

test('a banned login loses access at once', async () => {
  const b = await newPerson(mail('banned'));
  ok(await owner.from('memberships').insert({ org_id: org, email: b.email, role: 'manager' }));
  assert.ok(ok(await b.from('mills').select()).length > 0);
  ok(await admin.sql('update auth.users set banned = true where id = $1', [b.id]));
  await seesNothing(b, 'a banned login');
  assert.equal(ok(await b.rpc('my_email')), null);
});

test('a stranger who signs up cannot start a company unless the switch allows it', async () => {
  const stranger = await newPerson(mail('stranger'));
  const r = await startCompany(stranger, { p_name: 'Mine', p_mill_name: 'M' }, false);
  refused(r, 'a stranger made a company');
  assert.equal(r.error.hint, 'no_new_company');
  ok(await startCompany(owner, { p_name: 'Second', p_mill_name: 'M' }, false)); // an existing owner still can
  denied(await stranger.from('app_settings').select());
  denied(await owner.from('app_settings').update({ anyone_can_create_company: true }).eq('id', true).select());
});

// ------------------------------------------------------------ what the app may do at all

test('app_user has exactly the rights it needs, and not one more', async () => {
  const change = 'INSERT,SELECT,UPDATE';
  const expected = {
    ...Object.fromEntries(TABLES.map((t) => [`public.${t}`, change])), ...Object.fromEntries(VIEWS.map((v) => [`public.${v}`, 'SELECT'])),
    'public.memberships': 'DELETE,INSERT,SELECT,UPDATE', 'public.organizations': 'SELECT,UPDATE', 'public.tax_settings': 'SELECT,UPDATE', 'public.scale_photos': 'SELECT', 'public.file_data': 'INSERT,SELECT',
    'public.toll_terms': 'INSERT,SELECT', 'public.readings': 'SELECT',
  };
  const rights = ok(await admin.sql(`select c.oid::regclass::text as "table", n.nspname, string_agg(p, ',' order by p) as can
    from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join unnest('{SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER}'::text[]) p
    where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and c.relkind in ('r', 'v', 'm', 'p', 'f') and has_table_privilege('app_user', c.oid, p) group by 1, 2`));
  assert.deepEqual(Object.fromEntries(rights.map((r) => [r.nspname === 'public' ? `public.${r.table}` : r.table, r.can])), expected);

  const functions = ok(await admin.sql(`select n.nspname || '.' || p.proname as fn, has_function_privilege('app_user', p.oid, 'EXECUTE') as app, has_function_privilege('public', p.oid, 'EXECUTE') as everyone,
    p.prosecdef and not coalesce('search_path=""' = any (p.proconfig), false) as loose from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'auth') order by 1`));
  const helpers = ['can_see_mill', 'create_org', 'device_reading', 'from_app', 'has_mill_role', 'has_org_role', 'is_org_owner', 'my_email', 'my_mill_ids', 'my_org_ids', 'my_whole_org_ids', 'new_device_key', 'org_of_my_mill', 'scale_mill'];
  assert.deepEqual(functions.filter((f) => f.app).map((f) => f.fn), ['auth.uid', ...helpers.map((f) => `public.${f}`)]);
  assert.deepEqual(functions.filter((f) => f.everyone), [], 'a function open to everyone');
  assert.deepEqual(functions.filter((f) => f.loose), [], 'a function with the owner\'s rights that does not fix its search path');

  const loose = async (what, where) => assert.deepEqual(ok(await admin.sql(`select relname from pg_class where relnamespace = 'public'::regnamespace and ${where}`)), [], what);
  await loose('a counter open to the app', `case when relkind = 'S' then has_sequence_privilege('app_user', oid, 'USAGE, SELECT, UPDATE') end`);
  await loose('a table without row rules', `relkind = 'r' and not relrowsecurity`);
  await loose('a view that does not guard its filter', `relkind = 'v' and not coalesce(reloptions::text ~ 'security_(barrier|invoker)=(true|on)', false)`);

  const [role] = ok(await admin.sql(`select rolsuper, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls, exists (select from pg_auth_members where member = r.oid) as is_also_someone_else from pg_roles r where rolname = 'app_user'`));
  assert.ok(Object.values(role).every((v) => v === false), JSON.stringify(role));
});

test('the login tables, the switches and the list of applied files are closed to the app', async () => {
  const columns = { 'auth.users': 'banned', 'auth.sessions': 'token', 'auth.accounts': 'password', 'auth.verifications': 'value', 'auth.two_factors': 'secret', 'auth.rate_limits': 'count', 'public.app_settings': 'anyone_can_create_company', 'public.device_keys': 'hash', 'public.db_files': 'name', 'public.audit_log': 'before' };
  for (const [table, column] of Object.entries(columns)) {
    for (const who of [owner, clerk, rival, nobody]) {
      refused(await who.attempt(`select * from ${table}`), `${table} readable`, '42501');
      refused(await who.attempt(`select count(*) from ${table}`), `${table} countable`, '42501');
      refused(await who.attempt(`insert into ${table} default values`), `${table} written`, '42501');
      refused(await who.attempt(`update ${table} set ${column} = null`), `${table} changed`, '42501');
      refused(await who.attempt(`delete from ${table}`), `${table} emptied`, '42501');
    }
  }
});

test('app_user cannot give itself more power or switch the rules off', async () => {
  const me = pg.escapeIdentifier(ok(await admin.sql('select current_user as me'))[0].me);
  const attacks = [
    'alter role app_user bypassrls', 'alter role app_user login', 'create role thief', `grant ${me} to app_user`, 'set session authorization postgres',
    'alter table public.sales disable row level security', 'drop policy sale_read on public.sales', 'create policy open_up on public.sales using (true)',
    'alter table public.sales disable trigger all', 'drop trigger audit on public.sales', 'truncate public.sales', 'drop table public.sales', 'grant all on public.audit_log to app_user',
    'create table public.mine (id int)', 'create schema mine', `create or replace function public.my_email() returns text language sql as 'select null::text'`,
    'alter function public.my_email() owner to app_user', `select setval('public.audit_log_id_seq', 1)`, 'set session_replication_role = replica',
    // reading with the row rules "off" is refused, not answered
    'set local row_security = off; select * from public.sales',
  ];
  for (const sql of attacks) refused(await viewer.attempt(sql), sql, '42501');
  assert.equal(ok(await viewer.sql('select current_user as me'))[0].me, 'app_user');
});

test('nothing can be deleted for good through the app connection', async () => {
  const p = ok(await paddy(owner).select().single());
  for (const t of TABLES.filter((x) => x !== 'memberships')) refused(await owner.from(t).delete(), `${t} deleted for good`, '42501');
  assert.equal(ok(await owner.from('paddy_purchases').select().eq('id', p.id)).length, 1);
});

test('nobody can read, change or wipe the change history', async () => {
  for (const c of [owner, manager, accountant, rival]) {
    denied(await c.from('audit_log').select());
    refused(await c.from('audit_log').insert({ table_name: 'x', action: 'x' }));
    denied(await c.from('audit_log').delete().gte('id', 0).select());
  }
  assert.ok(ok(await admin.from('audit_log').select('id').eq('org_id', org)).length > 0, 'changes are written down');
});
