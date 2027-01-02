// Jasa giling, quality sheets, the dryer, scales, buyers on credit and old records, the normal way and attacked. Against the running app (see api-help.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { APP, Person, company, peopleAt, sampleOf, samples, sql, staff, today, uuid, finish } from './api-help.js';

let c, other, team;
const ok = async (answer, what = '') => { const { status, data } = await answer; assert.equal(status, 200, `${what} ${JSON.stringify(data)}`); return data; };
const add = (who, feature, row) => who.post(`/api/${feature}`, { id: uuid(), mill_id: c.mill, ...row });
const hint = async (answer, statuses = [400, 403]) => { const { status, data } = await answer; assert.ok(statuses.includes(status), `${status} ${JSON.stringify(data)}`); return data.hint; };
before(async () => {
  [c, other] = [await company('Kerja'), await company('Lain')];
  team = Object.fromEntries(await Promise.all(['manager', 'clerk', 'operator', 'accountant', 'viewer'].map(async (role) => [role, await staff(c, role)])));
});
after(finish);

test('a lot of somebody else, from the gate to the last rupiah, each step by the person whose job it is', async () => {
  const { owner } = c, { manager, clerk, operator, accountant, viewer } = team;
  const lotOwner = (await ok(add(clerk, 'toll-owners', { name: 'Kelompok Tani Contoh', kind: 'farmer' }))).id, lot = await ok(add(clerk, 'toll-lots', { owner_id: lotOwner, paddy_kg: 2000 }));
  assert.match(lot.code, /^T\d{6}-\d+$/);
  // Milled before anything was agreed: nothing goes back and nothing is asked yet.
  await ok(add(operator, 'toll-runs', { lot_id: lot.id, paddy_kg: 1500, rice_kg: 840, broken_kg: 40, bran_kg: 130, husk_kg: 300 }));
  const rice = (kg, who = manager) => add(who, 'toll-outs', { lot_id: lot.id, item: 'rice', kg, taken_by: 'Pak Contoh' }), fee = (amount_rp, who = accountant) => add(who, 'toll-fees', { lot_id: lot.id, amount_rp, how: 'cash' });
  assert.equal(await hint(rice(10)), 'no_terms');
  const terms = await ok(add(manager, 'toll-terms', { owner_id: lotOwner, fee_how: 'share', fee_rp: null, fee_pct: 10, rice_pct: null, extras: 'owner' }));
  await ok(manager.patch(`/api/toll-lots?id=${lot.id}`, { terms_id: terms.id }));
  assert.equal(await hint(add(operator, 'toll-runs', { lot_id: lot.id, paddy_kg: 501, rice_kg: 280 })), 'lot_empty', 'more paddy than there is left');
  assert.equal(await hint(rice(757)), 'too_much_out', 'the mill keeps its part');
  const before = (await ok(owner.sync(c.org))).stock.find((s) => s.item === 'rice')?.kg ?? 0;
  const out = await ok(rice(756));
  assert.equal(await hint(rice(1)), 'too_much_out');
  assert.equal(await hint(fee(1)), 'too_much_paid', 'the fee was rice, not money');
  for (const who of [clerk, operator, accountant, viewer]) assert.equal((await rice(1, who)).status, 403);
  await ok(manager.patch(`/api/toll-outs?id=${out.id}`, { deleted_at: new Date().toISOString() }));
  await ok(rice(700));
  // The mill's own stock only has the part it kept (84 kg), and no paddy of theirs.
  const stock = (await ok(owner.sync(c.org))).stock;
  assert.equal(before, 84); assert.equal(stock.find((s) => s.item === 'rice').kg, 84);
  assert.ok(!stock.some((s) => s.item === 'paddy' && s.kg), 'their paddy is not ours');
  // What each of them gets to see of it.
  const seen = Object.fromEntries(await Promise.all(Object.entries(team).map(async ([role, who]) => [role, await ok(who.sync(c.org))])));
  const count = (key) => Object.fromEntries(Object.entries(seen).map(([role, d]) => [role[0], d[key].length > 0]));
  assert.deepEqual([count('tollLots'), count('tollTerms'), count('tollRuns'), count('tollOuts')], [{ m: true, c: true, o: true, a: true, v: true }, { m: true, c: false, o: false, a: true, v: true }, { m: true, c: false, o: true, a: true, v: true }, { m: true, c: false, o: false, a: true, v: true }]);
  assert.ok(seen.operator.tollOwners.every((o) => !o.phone) && seen.clerk.tollOwners.length);
  const old = (await ok(team.manager.sync(c.org))).tollLots.find((l) => l.id === lot.id);
  assert.equal(old.settled_at, null, 'rice and by-products are still here');
});

test('a batch is measured once, and the sheet goes with the sale of that batch only', async () => {
  const { operator, manager, clerk } = team, row = await sampleOf(c, 'quality'), sheet = await ok(add(operator, 'quality', row));
  assert.match(sheet.code, /^Q\d{6}-\d+$/);
  assert.equal((await add(operator, 'quality', row)).status, 409, 'a second sheet for the same batch');
  for (const wrong of [{ broken_pct: 101 }, { water_pct: -1 }, { broken_pct: 10, menir_pct: 95 }, { run_id: null }, { toll_run_id: c.tollRun }]) await hint(add(operator, 'quality', { ...(await sampleOf(c, 'quality')), ...wrong }));
  assert.equal((await add(clerk, 'quality', await sampleOf(c, 'quality'))).status, 403);
  const sale = (more) => add(manager, 'sales', { ...samples(c).sales, sheet_id: sheet.id, ...more });
  assert.equal((await ok(sale())).sheet_id, sheet.id);
  await hint(sale({ item: 'bran' }));
  await hint(other.owner.post('/api/sales', { id: uuid(), ...samples(other).sales, sheet_id: sheet.id }));
});

// ------------------------------------------------------------ scales

const device = async (kind = 'scale', who = c) => { const { id } = await ok(who.owner.post('/api/devices', { id: uuid(), mill_id: who.mill, kind, name: 'Alat uji' })); return { id, key: (await ok(who.owner.post(`/api/devices/${id}/key`, {}))).key }; };
const send = (key, body, headers = {}) => new Person().post('/api/readings', body, { ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers });
const rested = (id) => sql('update public.devices set seen_at = null where id = $1', [id]);

test('a scale sends its weight without a login, and only its own key opens that one door', async () => {
  const scale = await device(), truck = await send(scale.key, { kg: 8420, stable: true });
  assert.deepEqual([truck.status, truck.data], [200, { kept: true }]);
  const [shown] = await ok(team.clerk.get(`/api/readings?mill=${c.mill}`));
  assert.deepEqual([shown.kg, shown.stable, shown.device_id], [8420, true, scale.id]);
  assert.equal((await ok(add(team.clerk, 'purchases', { ...samples(c).purchases, gross_kg: 8420, reading_id: shown.id }))).weighed, 'scale');
  assert.equal((await ok(add(team.clerk, 'purchases', { ...samples(c).purchases, gross_kg: 8420, reading_id: shown.id }))).weighed, 'typed', 'the same weighing twice');
  assert.equal((await ok(add(team.clerk, 'purchases', { ...samples(c).purchases, gross_kg: 8420, reading_id: uuid() }))).weighed, 'typed', 'a weighing that was made up');
  assert.equal((await add(team.clerk, 'purchases', { ...samples(c).purchases, weighed: 'scale' })).status, 400, 'nobody can just say so');
  // Who else sees the scale: nobody of another company or job.
  for (const who of [other.owner, team.accountant, team.viewer]) assert.deepEqual(await ok(who.get(`/api/readings?mill=${c.mill}`)), []);
  // The key is good for nothing else, and another key, a guess, or a login instead of a key is refused.
  for (const path of ['/api/me', `/api/sync?org=${c.org}`, `/api/readings?mill=${c.mill}`]) assert.equal((await new Person().get(path, { authorization: `Bearer ${scale.key}` })).status, 401, path);
  await rested(scale.id);
  for (const key of [null, '', `${scale.key}x`, scale.key.slice(0, -1), `giling_${'0'.repeat(64)}`, scale.key.toUpperCase(), "' or 1=1 --"]) await hint(send(key, { kg: 1, stable: true }), [401, 403]);
  assert.equal((await c.owner.post('/api/readings', { kg: 1 })).status, 401, 'the owner is no scale');
  assert.equal((await sql('select count(*)::int as n from public.readings where device_id = $1', [scale.id]))[0].n, 1, 'nothing of that was kept');
});

test('a whole truck from a made-up scale: full, empty, and the purchase is the difference', async () => {
  const scale = await device(), run = (key) => { const p = spawn(process.execPath, [new URL('../../scripts/scale.mjs', import.meta.url).pathname, '--pretend'], { env: { ...process.env, GILING_URL: APP, GILING_KEY: key } }); let text = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { text += d; }); return new Promise((done) => p.on('close', (code) => done({ code, text }))); };
  const driving = run(scale.key), still = async (kg) => { for (let i = 0; i < 100; i++) { const now = (await ok(team.clerk.get(`/api/readings?mill=${c.mill}`))).find((r) => r.device_id === scale.id); if (now?.stable && now.kg === kg) return now.id; await new Promise((r) => setTimeout(r, 120)); } throw new Error(`never ${kg} kg`); };
  const [reading_id, tare_id] = [await still(8420), await still(3120)];
  const bought = await ok(add(team.clerk, 'purchases', { ...samples(c).purchases, gross_kg: 5300, reading_id, tare_id }));
  assert.deepEqual([bought.weighed, bought.gross_kg], ['scale', 5300]);
  const { code, text } = await driving;
  assert.ok(code === 0 && /8420 kg\n/.test(text) && /moving/.test(text) && !/not sent/.test(text), text);
  const wrong = await run(`giling_${'0'.repeat(64)}`);
  assert.ok(wrong.code === 1 && /does not know this key/.test(wrong.text));
});

test('a forged or broken reading is refused, and too many at once are not kept', async () => {
  const scale = await device(), dryer = await device('dryer');
  for (const body of [{}, { kg: '8420' }, { kg: null }, { kg: -5 }, { kg: 1e9 }, { kg: [1] }, { kg: { $gt: 0 } }, { temp_c: 40 }, [], 5, null, { kg: 1, temp_c: 40 }]) assert.equal((await send(scale.key, body)).status, 400, JSON.stringify(body));
  for (const body of [{ kg: 5 }, { temp_c: 400 }, { water_pct: -1 }, { water_pct: 99 }]) assert.equal((await send(dryer.key, body)).status, 400, JSON.stringify(body));
  assert.equal((await send(scale.key, '{"kg":', { 'content-type': 'application/json' })).status, 400);
  assert.equal((await send(scale.key, JSON.stringify({ kg: 1, note: 'x'.repeat(200000) }), { 'content-type': 'application/json' })).status, 413);
  await rested(scale.id);
  const burst = await Promise.all(Array.from({ length: 30 }, (_, i) => send(scale.key, { kg: 100 + i, stable: true })));
  assert.ok(burst.every((a) => a.status === 200) && burst.filter((a) => a.data.kept).length <= 3, 'a scale that talks too fast');
  assert.deepEqual((await send(dryer.key, { temp_c: 41.5, water_pct: 18.2 })).data, { kept: true });
  // Connected again: the old key is worth nothing. Taken off: neither is the new one.
  const { key } = await ok(c.owner.post(`/api/devices/${scale.id}/key`, {}));
  await hint(send(scale.key, { kg: 1 }), [403]);
  for (const who of [team.manager, team.clerk, other.owner]) assert.equal((await who.post(`/api/devices/${scale.id}/key`, {})).status, 403);
  await ok(c.owner.patch(`/api/devices?id=${scale.id}`, { deleted_at: new Date().toISOString() }));
  await hint(send(key, { kg: 1 }), [403]);
  assert.ok(!JSON.stringify(await ok(c.owner.get(`/api/backup?org=${c.org}`))).includes(key) && !JSON.stringify(await ok(c.owner.sync(c.org))).includes('giling_'), 'a key is shown once and never again');
  const chart = await ok(team.operator.get(`/api/readings?mill=${c.mill}&device=${dryer.id}&since=${new Date(Date.now() - 3600e3).toISOString()}`));
  assert.deepEqual(chart.map((r) => [r.temp_c, r.water_pct]), [[41.5, 18.2]]);
  for (const bad of ['device=x&since=2026-01-01', `device=${dryer.id}`, `device=${dryer.id}&since=' or 1=1`]) assert.equal((await team.operator.get(`/api/readings?mill=${c.mill}&${bad}`)).status, 400, bad);
});

// ------------------------------------------------------------ buyers on credit and old records

test('a limit is the owner\'s: a manager is stopped at it, and the day a bill is due cannot be made up', async () => {
  const { owner } = c, { manager } = team, buyer = (await ok(add(owner, 'buyers', { name: 'Agen Batas', kind: 'distributor' }))).id, sell = (who, kg, more) => add(who, 'sales', { ...samples(c).sales, buyer_id: buyer, kg, price_per_kg: 10000, ...more });
  assert.equal((await manager.patch(`/api/buyers?id=${buyer}`, { limit_rp: 999999999 })).status, 403);
  await ok(owner.patch(`/api/buyers?id=${buyer}`, { limit_rp: 1000000, pay_days: 7 }));
  const first = await ok(sell(manager, 90));
  assert.equal(first.due_on, today(7));
  assert.equal(await hint(sell(manager, 20)), 'over_limit');
  assert.equal((await ok(sell(manager, 20, { paid: true }))).over_limit, false, 'paid at once is no debt');
  assert.equal((await ok(sell(owner, 20))).over_limit, true, 'the owner may, and it is written down');
  for (const more of [{ due_on: today(90) }, { over_limit: false }]) assert.equal((await sell(manager, 1, more)).status, 400);
  await ok(manager.patch(`/api/buyers?id=${buyer}`, { reminded_at: new Date().toISOString() }));
});

const file = (more = {}) => { const buyer_id = uuid(), farmer_id = uuid(); return { id: uuid(), mill_id: c.mill, name: 'Catatan lama.xlsx', farmers: [{ id: farmer_id, name: `Pak ${farmer_id.slice(0, 6)}`, village: 'Contoh' }], buyers: [{ id: buyer_id, name: `Agen ${buyer_id.slice(0, 6)}`, limit_rp: 5000000, pay_days: 14 }],
  advances: [{ id: uuid(), farmer_id, amount_rp: 300000 }], debts: [{ id: uuid(), buyer_id, amount_rp: 2500000, since_on: today(-40), note: 'Nota 12' }], stock: [{ id: uuid(), item: 'rice', kg: 500 }], ...more }; };
const rowsOf = async (id) => (await sql(`select (select count(*) from public.farmers where import_id = $1 and deleted_at is null)::int as f, (select count(*) from public.buyers where import_id = $1 and deleted_at is null)::int as b,
  (select count(*) from public.advances where import_id = $1 and deleted_at is null)::int as a, (select count(*) from public.debts where import_id = $1 and deleted_at is null)::int as d, (select count(*) from public.stock_adjustments where import_id = $1 and deleted_at is null)::int as s`, [id]))[0];

test('old records come in completely or not at all, once, and can be taken back', async () => {
  const good = file(), saved = await ok(c.owner.post('/api/import', good));
  assert.deepEqual([saved.counts, await rowsOf(good.id)], [{ farmers: 1, buyers: 1, debts: 2, stock: 1 }, { f: 1, b: 1, a: 1, d: 1, s: 1 }]);
  assert.equal((await ok(c.owner.post('/api/import', good))).id, good.id, 'sent twice, saved once');
  assert.deepEqual(await rowsOf(good.id), { f: 1, b: 1, a: 1, d: 1, s: 1 });
  const seen = await ok(c.owner.sync(c.org));
  assert.ok(seen.debts.some((d) => d.id === good.debts[0].id) && seen.imports.some((i) => i.id === good.id));
  // One bad row: nothing of the file stays.
  for (const part of [{ farmers: [{ id: uuid(), name: 'Baik' }, { id: uuid(), name: '' }] }, { debts: [{ id: uuid(), buyer_id: c.buyer, amount_rp: -1, since_on: today() }] }, { debts: [{ id: uuid(), buyer_id: c.buyer, amount_rp: 1, since_on: today(3) }] },
    { farmers: [{ id: uuid(), name: 'Pak \u202egpj.exe' }] }, { stock: [{ id: uuid(), item: 'gold', kg: 5 }] }, { advances: [{ id: uuid(), farmer_id: other.farmer, amount_rp: 1 }] }, { debts: [{ id: uuid(), buyer_id: other.buyer, amount_rp: 1, since_on: today() }] }]) {
    const bad = file(part);
    await hint(c.owner.post('/api/import', bad));
    assert.deepEqual([await rowsOf(bad.id), (await sql('select 1 from public.imports where id = $1', [bad.id])).length], [{ f: 0, b: 0, a: 0, d: 0, s: 0 }, 0]);
  }
  await ok(c.owner.patch(`/api/import?id=${good.id}`, { deleted_at: new Date().toISOString() }));
  assert.deepEqual(await rowsOf(good.id), { f: 0, b: 0, a: 0, d: 0, s: 0 });
});

test('an import is no back door: only the owner, only these columns, only so much, and names stay text', async () => {
  for (const who of [...Object.values(team), other.owner]) { const f = file(); assert.ok([400, 403].includes((await who.post('/api/import', f)).status)); assert.equal((await rowsOf(f.id)).f, 0); }
  const row = (part, more) => file({ [part]: [{ ...file()[part][0], ...more }] });
  for (const bad of [row('farmers', { mill_id: other.mill }), row('farmers', { created_by: other.owner.id }), row('debts', { paid: true }), row('advances', { kind: 'repay' }), row('advances', { approved_at: today() }), row('stock', { import_id: uuid() }), row('farmers', { name: { $gt: '' } }), row('buyers', { 'name) select 1; --': 'x' }),
    { ...file(), sales: [] }, { ...file(), counts: {} }, { ...file(), farmers: 'x' }, { ...file(), farmers: [null] }, { ...file(), farmers: [[]] }, { ...file(), id: '1' }, { ...file(), mill_id: null }, { ...file(), name: 5 }, { ...file(), farmers: Array(1001).fill({ name: 'x' }) }, { ...file(), stock: Array(6).fill({ item: 'rice', kg: 1 }) }, { id: uuid(), mill_id: c.mill, name: 'x' }, [], null]) {
    const { status, data } = await c.owner.post('/api/import', bad);
    assert.equal(status, 400, JSON.stringify(bad)?.slice(0, 120)); assert.doesNotMatch(JSON.stringify(data), /relation|constraint|policy|public\./);
  }
  assert.equal((await c.owner.post('/api/import', file({ farmers: Array.from({ length: 1000 }, () => ({ id: uuid(), name: 'y'.repeat(1100) })) }))).status, 413);
  const evil = ["Robert'); drop table public.farmers;--", '<script>alert(1)</script>', '=HYPERLINK("http://evil.example")', '${7*7}', '__proto__'].map((name) => ({ id: uuid(), name }));
  const f = file({ farmers: evil, advances: [] });
  await ok(c.owner.post('/api/import', f));
  const names = (await ok(c.owner.sync(c.org))).farmers.filter((x) => evil.some((e) => e.id === x.id)).map((x) => x.name);
  assert.deepEqual(names.sort(), evil.map((e) => e.name).sort());
  // A debt on an import is no free money: nothing of it is in the cash box, and the manager cannot add one alone.
  assert.equal((await add(team.manager, 'debts', { ...samples(c).debts })).status, 403);
});

// ------------------------------------------------------------ another job, or none

test('somebody who gets another job, moves to another mill, or leaves, loses at once what the old one could see and do', async () => {
  const mill = (await ok(c.owner.post('/api/mills', { id: uuid(), org_id: c.org, name: 'Tiga', capacity_t_day: 10 }))).id, two = { ...c, mill, ...(await peopleAt(c.owner, mill)) };
  const person = await staff(c, 'manager'), sees = async () => { const d = await ok(person.sync(c.org)); return [d.mills.map((m) => m.name).join(), d.sales.length > 0, d.tollTerms.length > 0, d.plantings.length > 0, d.debts.length > 0]; };
  await ok(add(c.owner, 'plantings', samples(c).plantings)); await ok(add(c.owner, 'debts', samples(c).debts)); await ok(add(c.owner, 'sales', samples(c).sales));
  assert.deepEqual(await sees(), ['Satu', true, true, true, true]);
  const job = async (role, mill_id) => { await ok(c.owner.del(`/api/team?id=${person.job}`)); if (role) person.job = (await ok(c.owner.post('/api/team', { org_id: c.org, email: person.email, role, mill_id }))).id; };
  await job('operator', c.mill);
  assert.deepEqual(await sees(), ['Satu', false, false, false, false]);
  for (const [f, row] of [['sales', samples(c).sales], ['toll-outs', samples(c)['toll-outs']], ['plantings', samples(c).plantings]]) assert.equal((await person.post(`/api/${f}`, { id: uuid(), ...row })).status, 403, f);
  await job('manager', mill);
  assert.deepEqual(await sees(), ['Tiga', false, true, false, false]);
  assert.equal((await person.post('/api/sales', { id: uuid(), ...samples(c).sales })).status, 403);
  await ok(person.post('/api/sales', { id: uuid(), ...samples(two).sales }));
  await job(null);
  assert.deepEqual(await sees(), ['', false, false, false, false]);
  for (const [f, row] of Object.entries(samples(two))) assert.ok([400, 403].includes((await person.post(`/api/${f}`, { id: uuid(), ...row })).status), f);
});
