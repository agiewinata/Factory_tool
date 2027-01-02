// The app's own API, attacked on purpose: every one of these has to fail (see login.test.js for what it needs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { request } from 'node:http';
import { APP, Person, changes, company, jpeg, sampleOf, samples, sql, staff, today, uuid, finish } from './api-help.js';

let ours, theirs, rows, theirRows;
const JOBS = {};
const JPG = { 'content-type': 'image/jpeg' };
/** One saved record of every feature. */
async function oneOfEach(c) {
  const made = {};
  for (const feature of Object.keys(samples(c))) made[feature] = (await c.owner.post(`/api/${feature}`, { id: uuid(), ...(await sampleOf(c, feature)) })).data;
  return made;
}
before(async () => {
  [ours, theirs] = [await company('Kita'), await company('Mereka')];
  [rows, theirRows] = [await oneOfEach(ours), await oneOfEach(theirs)];
  for (const role of ['manager', 'clerk', 'operator', 'accountant', 'viewer']) JOBS[role] = await staff(ours, role);
});
after(finish);

/** A request with the address exactly as written (fetch would tidy up "../" first). Gives the status. */
const exactly = (who, method, path, body) => new Promise((done, fail) => {
  const { hostname, port } = new URL(APP);
  const out = request({ hostname, port, method, path, headers: { ...JPG, origin: APP, cookie: who.cookie(), 'content-length': body?.length ?? 0 } }, (r) => { r.resume(); done(r.statusCode); });
  out.on('error', fail).end(body);
});
/** What an Excel file with old records turns into. */
const oldRecords = ({ mill, farmer, buyer }) => ({ id: uuid(), mill_id: mill, name: 'Catatan lama.xlsx', farmers: [{ id: uuid(), name: 'Bu Lama' }], buyers: [], advances: [{ id: uuid(), farmer_id: farmer, amount_rp: 100000 }], debts: [{ id: uuid(), buyer_id: buyer, amount_rp: 250000, since_on: today(-30) }], stock: [{ id: uuid(), item: 'rice', kg: 100 }] });
/** Every route there is: [method, path, body, headers]. */
const everyRoute = () => [
  ['GET', '/api/me'], ['GET', `/api/sync?org=${ours.org}`], ['GET', `/api/backup?org=${ours.org}`],
  ['POST', '/api/company', { name: 'X', mill: 'Y', capacity: 1 }],
  ['PATCH', `/api/tax?org=${ours.org}`, { entity: 'pt' }], ['POST', '/api/team', { org_id: ours.org, email: 'x@giling.test', role: 'owner', mill_id: null }], ['DELETE', `/api/team?id=${JOBS.clerk.job}`],
  ...Object.entries(samples(ours)).flatMap(([f, row]) => [['POST', `/api/${f}`, row], ...(changes[f] ? [['PATCH', `/api/${f}?id=${rows[f].id}`, changes[f]()]] : [])]),
  ['PUT', `/api/photos/${ours.mill}/${uuid()}.jpg`, jpeg(), JPG], ['GET', `/api/photos/${ours.mill}/${uuid()}.jpg`],
  ['PUT', `/api/files/${uuid()}?org=${ours.org}&permit=${rows.permits.id}`, jpeg(), JPG], ['GET', `/api/files/${uuid()}`],
  ['POST', '/api/import', oldRecords(ours)], ['PATCH', `/api/import?id=${uuid()}`, { deleted_at: new Date().toISOString() }], ['POST', `/api/devices/${rows.devices.id}/key`, {}], ['GET', `/api/readings?mill=${ours.mill}`],
  ['GET', `/api/books?org=${ours.org}&year=2026`], ['GET', `/api/history?mill=${ours.mill}&kind=buys&year=2026`],
];
/** What the attack left behind at the two companies (every change is written down there): nothing may be added. */
const state = async () => JSON.stringify(await sql(`select (select count(*) from public.audit_log where org_id = any ($1)) as changes, (select count(*) from public.organizations where name = 'X') as orgs,
  (select count(*) from public.scale_photos where split_part(path, '/', 1) = any ($2)) as photos, (select count(*) from public.files where org_id = any ($1)) as files`, [[ours.org, theirs.org], [ours.mill, theirs.mill]]));
/** An error says a code and a sentence, never a table, column, rule or file name. */
function saysNothing({ data, status }, what) {
  assert.ok(typeof data.code === 'string' && typeof data.message === 'string', `${what}: ${JSON.stringify(data)}`);
  assert.deepEqual(Object.keys(data).filter((k) => !['code', 'message', 'hint'].includes(k)), [], what);
  assert.doesNotMatch(JSON.stringify(data), /relation|constraint|column|row-level|policy|syntax|select|insert|public\.|paddy_purchases|_key|_fkey|node_modules|\.ts/i, `${what} ${status}`);
}
async function refused(who, list, statuses, why) {
  const was = await state();
  for (const [method, path, body, headers] of list) {
    const answer = await who.ask(method, path, body, headers);
    assert.ok(statuses.includes(answer.status), `${why}: ${method} ${path} gave ${answer.status} ${JSON.stringify(answer.data).slice(0, 200)}`);
    if (answer.status !== 200) saysNothing(answer, `${method} ${path}`);
  }
  assert.equal(await state(), was, `${why}: something was saved`);
}

test('no login, or a login that was tampered with: nothing opens', async () => {
  await refused(new Person(), everyRoute(), [401], 'no cookie');
  const [name, value] = [...ours.owner.cookies].find(([k]) => k.endsWith('session_token'));
  const [token] = decodeURIComponent(value).split('.');
  const signed = (t, key) => encodeURIComponent(`${t}.${createHmac('sha256', key).update(t).digest('base64')}`);
  for (const [why, cookie] of Object.entries({
    'other token, same signature': value.replace(value[0], value[0] === 'a' ? 'b' : 'a'), 'no signature': token, 'empty signature': `${token}.`,
    'signed with a guessed key': signed(token, 'better-auth-secret-12345678901234567890'), 'sql': encodeURIComponent("' or 1=1 --"), 'junk': '%00%ff', 'empty': '',
  })) await refused(Object.assign(new Person(), { cookies: new Map([[name, cookie]]) }), everyRoute().slice(0, 6), [401], why);
  await sql(`update auth.sessions set expires_at = now() - interval '1 second' where user_id = $1`, [theirs.owner.id]);
  await refused(theirs.owner, everyRoute(), [401], 'expired');
  await theirs.owner.signIn();
});

test('another company: nothing to see, nothing to change', async () => {
  const thief = theirs.owner, seen = (await thief.sync(ours.org)).data;
  for (const [key, value] of Object.entries(seen)) assert.ok(value === null || (Array.isArray(value) ? !value.length : key === 'more'), key);
  assert.deepEqual((await thief.sync(ours.org, undefined, { gate: '00000000-0000-0000-0000-000000000000', buys: '00000000-0000-0000-0000-000000000000' })).data, { gate: [], buys: [], more: {} });
  const open = new RegExp('^/api/(me$|company$|sync|photos|books|history|readings)'), files = (path) => path.startsWith('/api/files');
  await refused(thief, everyRoute().filter(([method, path]) => !open.test(path) && !(method === 'GET' && files(path))), [400, 403], 'other company');
  assert.deepEqual((await thief.get(`/api/books?org=${ours.org}&year=${today().slice(0, 4)}`)).data, { year: Number(today().slice(0, 4)), days: [], costs: [], money: [] });
  assert.deepEqual((await thief.get(`/api/history?mill=${ours.mill}&kind=buys&year=${today().slice(0, 4)}`)).data, { rows: [], more: null });
  // Their own mill with our farmer, buyer, truck, order or mill.
  const t = samples(theirs);
  await refused(thief, [
    ['POST', '/api/purchases', { ...t.purchases, farmer_id: ours.farmer }], ['POST', '/api/purchases', { ...t.purchases, gate_visit_id: rows.gate.id }], ['POST', '/api/milling', { ...t.milling, farmer_id: ours.farmer }],
    ['POST', '/api/sales', { ...t.sales, buyer_id: ours.buyer }], ['POST', '/api/sales', { ...t.sales, order_id: rows.orders.id }], ['POST', '/api/orders', { ...t.orders, buyer_id: ours.buyer }],
    ['POST', '/api/gate', { ...t.gate, farmer_id: ours.farmer }], ['POST', '/api/advances', { ...t.advances, farmer_id: ours.farmer }], ['POST', '/api/advances', { ...t.advances, mill_id: ours.mill }],
    ['POST', '/api/toll-terms', { ...t['toll-terms'], owner_id: ours.lotOwner }], ['POST', '/api/toll-lots', { ...t['toll-lots'], owner_id: ours.lotOwner }], ...['toll-runs', 'toll-outs', 'toll-fees'].map((f) => ['POST', `/api/${f}`, { ...t[f], lot_id: ours.lot }]),
    ['POST', '/api/quality', { ...t.quality, toll_run_id: ours.tollRun }], ['POST', '/api/quality', { ...t.quality, toll_run_id: null, run_id: rows.milling.id }], ['POST', '/api/drying', { ...t.drying, lot_id: ours.lot }], ['POST', '/api/drying', { ...t.drying, device_id: rows.devices.id }],
    ['POST', '/api/plantings', { ...t.plantings, farmer_id: ours.farmer }], ['POST', '/api/debts', { ...t.debts, buyer_id: ours.buyer }], ['POST', '/api/debts', { ...t.debts, buyer_id: null, farmer_id: ours.farmer }],
    ['POST', '/api/import', { ...oldRecords(theirs), mill_id: ours.mill }], ['POST', '/api/import', { ...oldRecords(theirs), debts: [{ id: uuid(), buyer_id: ours.buyer, amount_rp: 1, since_on: today(-1) }] }], ['POST', '/api/import', { ...oldRecords(theirs), advances: [{ id: uuid(), farmer_id: ours.farmer, amount_rp: 1 }] }],
    ['POST', '/api/permits', { ...t.permits, mill_id: ours.mill }], ['POST', '/api/team', { org_id: theirs.org, email: 'x@giling.test', role: 'clerk', mill_id: ours.mill }],
  ], [400, 403, 409], 'mixed companies');
  // Our record's id with their data: not saved, and it does not say whose it is.
  await refused(thief, Object.keys(t).map((f) => ['POST', `/api/${f}`, { id: rows[f].id, ...t[f] }]), [409], 'an id that is taken');
});

test('each job only does its own work', async () => {
  const MAY = { // [adds, changes]
    manager: [['gate', 'purchases', 'milling', 'sales', 'stock', 'expenses', 'advances', 'orders', 'cash', 'permits', 'farmers', 'buyers', 'machines', 'notices', 'toll-owners', 'toll-terms', 'toll-lots', 'toll-runs', 'toll-outs', 'toll-fees', 'quality', 'drying', 'plantings'],
      ['gate', 'purchases', 'milling', 'sales', 'stock', 'expenses', 'advances', 'orders', 'permits', 'farmers', 'buyers', 'machines', 'notices', 'toll-owners', 'toll-lots', 'toll-runs', 'toll-outs', 'toll-fees', 'quality', 'drying', 'plantings', 'debts']],
    clerk: [['gate', 'purchases', 'farmers', 'notices', 'toll-owners', 'toll-lots'], ['gate', 'notices']],
    operator: [['milling', 'farmers', 'notices', 'toll-runs', 'quality', 'drying'], ['machines', 'notices', 'drying']],
    accountant: [['expenses', 'cash', 'notices', 'toll-fees'], ['sales', 'notices', 'debts']],
    viewer: [[], []],
  };
  for (const [role, [adds, edits]] of Object.entries(MAY)) {
    const all = Object.entries(samples(ours));
    await refused(JOBS[role], [
      ...all.filter(([f]) => !adds.includes(f)).map(([f, row]) => ['POST', `/api/${f}`, row]),
      ...all.filter(([f]) => !edits.includes(f) && changes[f]).map(([f]) => ['PATCH', `/api/${f}?id=${rows[f].id}`, changes[f]()]),
      ['PATCH', `/api/mills?id=${ours.mill}`, { approve_over_rp: 1 }], ['POST', '/api/team', { org_id: ours.org, email: JOBS[role].email, role: 'owner', mill_id: null }],
      ['DELETE', `/api/team?id=${JOBS.viewer.job}`], ['GET', `/api/backup?org=${ours.org}`], ['POST', '/api/import', oldRecords(ours)], ['POST', `/api/devices/${rows.devices.id}/key`, {}], ['PATCH', `/api/buyers?id=${ours.buyer}`, { limit_rp: 1 }], ...(role === 'accountant' ? [] : [['PATCH', `/api/tax?org=${ours.org}`, { entity: 'pt' }]]),
      ...(['manager', 'clerk'].includes(role) ? [] : [['PUT', `/api/photos/${ours.mill}/${uuid()}.jpg`, jpeg(), JPG]]),
    ], [400, 403], role);
    for (const f of adds) assert.equal((await JOBS[role].post(`/api/${f}`, { ...(await sampleOf(ours, f)), ...(f === 'permits' ? { mill_id: ours.mill } : {}) })).status, 200, `${role} adds ${f}`);
  }
  // A permit of the whole company is not for somebody of one mill, whatever their job there.
  await refused(JOBS.manager, [['POST', '/api/permits', samples(ours).permits], ['PATCH', `/api/permits?id=${rows.permits.id}`, changes.permits()]], [403], 'a manager of one mill');
  // Closer: paying, backdating and deleting beyond the job.
  const old = new Date(Date.now() - 15 * 864e5).toISOString(); // a phone without signal may be two weeks late, not more
  await refused(JOBS.clerk, [['POST', '/api/purchases', { ...samples(ours).purchases, paid: true }], ['POST', '/api/purchases', { ...samples(ours).purchases, created_at: old }],
    ['PATCH', `/api/purchases?id=${rows.purchases.id}`, { deleted_at: old }]], [403], 'clerk');
  await refused(JOBS.accountant, [['PATCH', `/api/sales?id=${rows.sales.id}`, { deleted_at: old }], ['POST', '/api/expenses', { ...samples(ours).expenses, spent_on: today(-60) }]], [403], 'accountant');
  await refused(ours.owner, [['DELETE', `/api/team?id=${(await sql('select id from public.memberships where org_id = $1 and role = $2', [ours.org, 'owner']))[0].id}`]], [403], 'the owner cannot remove themselves');
  const seen = (await JOBS.clerk.sync(ours.org)).data;
  assert.deepEqual([seen.sales, seen.buyers, seen.runs, seen.cash, seen.expenses, seen.orders, seen.adj, seen.people, seen.activity, seen.owedSales, seen.turnover], Array(11).fill([]));
  // What they do get of it: the kilos of rice for the clerk, and for the operator the name of who ordered.
  await ours.owner.post('/api/milling', { id: uuid(), ...samples(ours).milling });
  await ours.owner.patch(`/api/buyers?id=${ours.buyer}`, { phone: '081234567890' });
  const made = (await JOBS.clerk.sync(ours.org)).data.riceToday, operators = (await JOBS.operator.sync(ours.org)).data;
  assert.deepEqual([...new Set(made.flatMap(Object.keys))].sort(), ['created_at', 'mill_id', 'rice_kg']);
  assert.ok(operators.buyers.length && operators.buyers.every((b) => b.name && !b.phone), 'the operator knows who an order is for, not their number');
  assert.deepEqual([operators.riceToday, operators.sales, operators.owedSales], [[], [], []]);
});

test('only the listed columns can be sent', async () => {
  const bad = { created_by: ours.owner.id, paid_at: '2026-01-01', approved_by: ours.owner.id, approved_at: '2026-01-01', pay_ok_by: ours.owner.id, updated_at: '2026-01-01', deleted_at: '2026-01-01', net_kg: 1, total_rp: 1, expected_rp: 1, constructor: 1, 'id"; drop table sales; --': 1, 'mill_id = mill_id, paid': true };
  const s = samples(ours);
  await refused(ours.owner, [
    ...Object.keys(s).flatMap((f) => Object.entries(bad).map(([k, v]) => ['POST', `/api/${f}`, { ...s[f], [k]: v }])),
    ...Object.keys(s).filter((f) => changes[f]).flatMap((f) => ['id', 'org_id', 'mill_id', 'created_by', 'created_at', 'approved_by', 'paid_at', 'gross_kg', 'amount_rp', 'kg'].map((k) => ['PATCH', `/api/${f}?id=${rows[f].id}`, { [k]: theirs.org }])),
    ['PATCH', `/api/tax?org=${ours.org}`, { org_id: theirs.org }],
    ['POST', '/api/company', { name: 'X', mill: 'Y', capacity: 1, id: uuid() }], ['POST', '/api/team', { org_id: ours.org, email: 'x@giling.test', role: 'clerk', mill_id: null, created_at: '2020-01-01' }],
  ], [400], 'extra columns');
});

test('SQL, junk and odd values in every field and in the address', async () => {
  const s = samples(ours), evil = ["'; drop table public.sales; --", "1); delete from auth.users; --", '$1', '\u0000', '\u202e', 'x'.repeat(5000), {}, [], ['a'], { $gt: '' }, 1e400, -1, '1e999', 'NaN', true];
  const saved = [], fields = Object.entries(s).flatMap(([f, row]) => ['id', ...Object.keys(row)].map((field) => [f, row, field]));
  await Promise.all(fields.map(async ([f, row, field]) => { for (const value of evil) {
    const answer = await ours.owner.post(`/api/${f}`, { ...row, [field]: value });
    assert.ok([200, 400, 403, 409].includes(answer.status), `${f}.${field} = ${JSON.stringify(value)?.slice(0, 40)}: ${answer.status}`);
    if (answer.status === 200) saved.push([f, field, value, answer.data[field]]); else saysNothing(answer, `${f}.${field}`);
  } }));
  // What was saved is saved as plain text (or a plain number), exactly as typed.
  for (const [f, field, value, back] of saved) if (typeof value === 'string' && typeof back === 'string' && !/_(at|on)$/.test(field)) assert.equal(back, value, `${f}.${field}`);
  for (const text of ["' or '1'='1", '1;select 1', '../..', '{}', 'null', '%27', uuid() + "'", '']) {
    const q = encodeURIComponent(text);
    await refused(ours.owner, [['GET', `/api/sync?org=${q}`], ['GET', `/api/backup?org=${q}`], ['PATCH', `/api/sales?id=${q}`, { paid: true }], ['DELETE', `/api/team?id=${q}`], ['PATCH', `/api/tax?org=${q}`, { entity: 'pt' }]], [400], 'address');
  }
  for (const text of ['[1]', '"x"', '5', '{', `{"buys":"' or 1=1"}`, '{"buys":-1}', '{"buys":1.5}', '{"activity":"1 or 1=1"}', '{"sales":9e15}', '{"gate":[1]}', '{"gate":{}}']) {
    await refused(ours.owner, [['GET', `/api/sync?org=${ours.org}&since=${encodeURIComponent(text)}`]], [400], `since=${text}`);
  }
  for (const text of ['[]', '{"buys":1}', '{"gate":"x"}', `{"gate":"' or true"}`]) await refused(ours.owner, [['GET', `/api/sync?org=${ours.org}&more=${encodeURIComponent(text)}`]], [400], `more=${text}`);
  assert.equal((await ours.owner.sync(ours.org, { nonsense: "'; drop table x", __proto__: 1 })).status, 200);
  assert.equal((await sql('select count(*)::int as n from public.sales'))[0].n > 0, true);
});

test('another website, wrong kind of body, too big', async () => {
  const writes = everyRoute().filter(([method]) => method !== 'GET'), was = await state();
  for (const origin of ['https://evil.test', 'http://localhost:9999', 'null', `${APP}.evil.test`, 'http://localhost']) {
    await refused(ours.owner, writes.map(([m, p, b, h]) => [m, p, b, { ...h, origin }]), [403], origin);
    for (const path of ['sign-in/email', 'sign-up/email', 'sign-out', 'request-password-reset', 'two-factor/disable']) assert.equal((await ours.owner.post(`/api/auth/${path}`, { email: ours.owner.email }, { origin })).status, 403, path);
  }
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', '']) {
    await refused(ours.owner, writes.filter(([m, p]) => m !== 'DELETE' && !p.startsWith('/api/photos')).map(([m, p, b]) => [m, p, JSON.stringify(b), { 'content-type': type }]), [400], `type ${type}`);
  }
  await refused(ours.owner, [['POST', '/api/expenses', '{'], ['POST', '/api/expenses', ''], ['POST', '/api/expenses', '[]'], ['POST', '/api/expenses', 'null'], ['POST', '/api/expenses', '5'], ['POST', '/api/expenses', '{}'],
    ['POST', '/api/expenses', '[[{}]]'], ['PATCH', `/api/expenses?id=${rows.expenses.id}`, '{}'], ['POST', '/api/company', 'null'], ['POST', '/api/expenses', JSON.stringify(Array(501).fill({}))]], [400], 'odd bodies');
  await refused(ours.owner, [['POST', '/api/expenses', JSON.stringify({ note: 'x'.repeat(200000) })], ['POST', '/api/auth/sign-in/email', JSON.stringify({ email: 'x'.repeat(20000), password: 'y' })]], [413], 'too big');
  for (const [method, path] of [['DELETE', `/api/sales?id=${rows.sales.id}`], ['PUT', '/api/sales'], ['GET', '/api/sales'], ['DELETE', `/api/photos/${ours.mill}/${uuid()}.jpg`]]) assert.equal((await ours.owner.ask(method, path)).status, 405, `${method} ${path}`);
  assert.equal(await state(), was);
});

test('photos: only your own mill, only JPEG, never swapped', async () => {
  const id = uuid(), path = `/api/photos/${ours.mill}/${id}.jpg`, first = jpeg(3000, 1);
  assert.equal((await JOBS.clerk.ask('PUT', path, first, JPG)).status, 200);
  assert.equal((await JOBS.clerk.ask('PUT', path, jpeg(3000, 2), JPG)).status, 200);
  assert.ok(first.equals((await ours.owner.get(path)).data), 'the first photo stays');
  assert.equal((await theirs.owner.get(path)).status, 404);
  assert.equal((await JOBS.operator.get(path)).status, 404, 'the operator does not see purchases');
  await refused(theirs.owner, [['PUT', path, jpeg(), JPG], ['PUT', `/api/photos/${ours.mill}/${uuid()}.jpg`, jpeg(), JPG]], [403], 'photo for another mill');
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(50)]), fresh = () => `/api/photos/${ours.mill}/${uuid()}.jpg`;
  await refused(JOBS.clerk, [['PUT', fresh(), png, JPG], ['PUT', fresh(), Buffer.from('<svg onload=alert(1)>'), JPG], ['PUT', fresh(), Buffer.alloc(0), JPG], ['PUT', fresh(), jpeg(), { 'content-type': 'image/png' }], ['PUT', fresh(), jpeg(), { 'content-type': 'text/html' }]], [400], 'not a JPEG');
  await refused(JOBS.clerk, [['PUT', fresh(), jpeg(400001), JPG]], [413], 'too big');
  const m = ours.mill;
  for (const odd of [`${m}/../${theirs.mill}/${id}.jpg`, `${m}/x/../../${theirs.mill}/${id}.jpg`, `${m}/..%2f${theirs.mill}%2f${id}.jpg`, `${m}%2f${id}.jpg/x.jpg`, `${m}/${id}.jpg%00`, `${m}/${id}.jpg.html`, `${m}/${id}.JPG`, `${m.toUpperCase()}/${id}.jpg`, `${m}/%2e%2e%2f${id}.jpg`, `${m}/${id}.jpg/`, `..%2f..%2fauth/${id}.jpg`, `${m}/${id}`]) {
    for (const method of ['PUT', 'GET']) {
      const status = await exactly(JOBS.clerk, method, `/api/photos/${odd}`, method === 'PUT' ? jpeg() : undefined);
      assert.ok([308, 400, 403, 404].includes(status), `${method} ${odd}: ${status}`);
    }
  }
  assert.equal((await sql('select 1 from public.scale_photos where path !~ $1 or path like $2', ['^[0-9a-f-]{36}/[0-9a-f-]{36}\\.jpg$', `${theirs.mill}/%`])).length, 0, 'nothing got in elsewhere');
  // Someone else's photo cannot stand under a purchase.
  assert.equal((await JOBS.clerk.post('/api/purchases', { id: uuid(), ...samples(ours).purchases, photo: `${ours.mill}/${id}.jpg` })).status, 400);
});

test('someone removed from the company, or without one, sees nothing', async () => {
  const gone = JOBS.viewer;
  await ours.owner.del(`/api/team?id=${gone.job}`);
  assert.deepEqual((await gone.get('/api/me')).data.mine, []);
  assert.deepEqual((await gone.sync(ours.org)).data.farmers, []);
  await refused(gone, [['GET', `/api/backup?org=${ours.org}`], ['PATCH', `/api/sales?id=${rows.sales.id}`, { paid: true }]], [403], 'removed');
  await sql('update public.app_settings set anyone_can_create_company = false');
  const answer = await gone.post('/api/company', { name: 'X', mill: 'Y', capacity: 1 });
  await sql('update public.app_settings set anyone_can_create_company = true');
  assert.deepEqual([answer.status, answer.data.hint], [400, 'no_new_company']);
  assert.ok(theirRows.sales.id);
});
