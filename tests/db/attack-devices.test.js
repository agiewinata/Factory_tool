// A batch's quality sheet, weight from the scale, and the dryer: a made-up weight never counts as weighed, and a key opens nothing but its own device.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

let cast, owner, manager, clerk, operator, accountant, viewer, rival, mill, mill2, mill3, farmer, paddy;
before(async () => {
  cast = await twoCompanies('d');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, mill, mill2, mill3, farmer, paddy } = cast);
});
after(() => cast?.finish());

const nobody = as(''); // a device has no login
const connect = async (kind, at = mill, who = owner) => {
  const { id } = ok(await who.from('devices').insert({ mill_id: at.id, kind, name: 'Alat uji' }).select().single());
  return { id, key: ok(await who.rpc('new_device_key', { p_device: id })) };
};
const send = (key, n = {}) => nobody.rpc('device_reading', { p_key: key, p_kg: null, p_stable: null, p_temp: null, p_water: null, ...n });
/** The scale shows this; the clock of the scale is put back, so the next one is not too fast. */
const weigh = async (device, kg, stable = true) => {
  ok(await admin.sql('update public.devices set seen_at = null where id = $1', [device.id]));
  assert.equal(ok(await send(device.key, { p_kg: kg, p_stable: stable })), true);
  return ok(await admin.sql('select id from public.readings where device_id = $1 order by at desc limit 1', [device.id]))[0].id;
};
const buy = async (extra, who = clerk) => { const r = ok(await paddy(who, extra).select().single()); return [r.weighed, r.reading_id, r.tare_id]; };

test('only the owner connects a device, and nobody can read its key afterwards', async () => {
  for (const who of [manager, clerk, operator, accountant, viewer]) refused(await who.from('devices').insert({ mill_id: mill.id, kind: 'scale', name: 'X' }), 'a device connected by staff', '42501');
  const scale = await connect('scale');
  assert.match(scale.key, /^giling_[0-9a-f]{64}$/);
  for (const who of [manager, clerk, rival, nobody]) refused(await who.rpc('new_device_key', { p_device: scale.id }), 'a key for someone else', '42501');
  for (const who of [owner, rival]) refused(await who.sql('select * from public.device_keys'), 'the keys can be read', '42501');
  assert.ok(!JSON.stringify(ok(await owner.from('devices').select())).includes('hash'));
  assert.ok(!JSON.stringify(ok(await admin.from('audit_log').select().eq('org_id', cast.org))).includes(scale.key), 'a key in the history');
  const again = ok(await owner.rpc('new_device_key', { p_device: scale.id }));
  refused(await send(scale.key, { p_kg: 1 }), 'the old key still works', '42501');
  assert.equal(ok(await send(again, { p_kg: 1, p_stable: true })), true);
  refused(await owner.from('devices').update({ name: 'Lain' }).eq('id', scale.id), 'a device renamed', 'P0001');
  ok(await owner.from('devices').update({ deleted_at: now() }).eq('id', scale.id));
  refused(await send(again, { p_kg: 1 }), 'a device that was taken off', '42501');
});

test('a key is worth nothing but a number for its own device, and wrong numbers are refused', async () => {
  const scale = await connect('scale'), dryer = await connect('dryer');
  for (const key of ['', 'giling_', scale.key.toUpperCase(), `${scale.key} `, "' or true --"]) refused(await send(key, { p_kg: 1 }), `key ${key}`, '42501');
  refused(await send(scale.key, { p_temp: 40 }), 'heat from a scale', 'P0001');
  refused(await send(dryer.key, { p_kg: 40 }), 'weight from a dryer', 'P0001');
  refused(await send(scale.key, {}), 'nothing', 'P0001');
  for (const kg of [-1, 100001, 'NaN']) refused(await send(scale.key, { p_kg: kg }), `${kg} kg`, '23514');
  for (const sql of ['insert into public.readings (mill_id, device_id, kg) values ($1, $2, 1)', 'update public.readings set kg = 1 where mill_id = $1 and device_id = $2', 'delete from public.readings where mill_id = $1 and device_id = $2']) {
    refused(await owner.attempt(sql, [mill.id, scale.id]), sql, '42501');
  }
  assert.equal(ok(await send(scale.key, { p_kg: 10 })), true);
  assert.equal(ok(await send(scale.key, { p_kg: 11 })), false, 'faster than a scale needs to be');
  // who reads the numbers
  ok(await send(dryer.key, { p_temp: 42, p_water: 18 }));
  const kinds = async (who) => [...new Set(ok(await who.from('readings').select()).map((r) => (r.kg === null ? 'dryer' : 'scale')))].sort();
  assert.deepEqual(await kinds(manager), ['dryer', 'scale']);
  assert.deepEqual([await kinds(clerk), await kinds(operator)], [['scale'], ['dryer']]);
  for (const who of [accountant, viewer, rival, nobody]) assert.deepEqual(await kinds(who), []);
});

test('"from the scale" only when the scale of this mill sent that very weight, a moment ago, and once', async () => {
  const scale = await connect('scale'), far = await connect('scale', mill2), dryer = await connect('dryer'), typed = ['typed', null, null];
  const full = await weigh(scale, 8420), empty = await weigh(scale, 3120);
  assert.deepEqual(await buy({ gross_kg: 5300, reading_id: full, tare_id: empty }), ['scale', full, empty], 'the truck with its load, minus the empty truck');
  assert.deepEqual(await buy({ gross_kg: 5300, reading_id: full, tare_id: empty }), typed, 'the same weighing used twice');
  assert.deepEqual(await buy({ gross_kg: 900, weighed: 'scale' }), typed, 'somebody just said so');
  const one = await weigh(scale, 1000);
  assert.deepEqual(await buy({ gross_kg: 1200, reading_id: one }), typed, '200 kg more than the scale said');
  assert.deepEqual(await buy({ gross_kg: 1000, reading_id: one, tare_id: one }), typed);
  assert.deepEqual(await buy({ gross_kg: 1000, reading_id: await weigh(scale, 1000, false) }), typed, 'the scale was still moving');
  assert.deepEqual(await buy({ gross_kg: 1000, reading_id: await weigh(far, 1000) }), typed, 'the scale of another mill');
  ok(await send(dryer.key, { p_water: 20 }));
  assert.deepEqual(await buy({ gross_kg: 20, reading_id: ok(await admin.sql('select id from public.readings where device_id = $1', [dryer.id]))[0].id }), typed, 'a dryer');
  ok(await admin.sql(`update public.readings set at = now() - interval '13 hours' where id = $1`, [one]));
  assert.deepEqual(await buy({ gross_kg: 1000, reading_id: one }), typed, 'from yesterday');
  refused(await manager.from('paddy_purchases').update({ weighed: 'scale' }).eq('weighed', 'typed').eq('mill_id', mill.id), 'made into a weighed one later', 'P0001');
});

test('a purchase that is put right keeps its weighing, but not another weight', async () => {
  const scale = await connect('scale'), r1 = await weigh(scale, 2000);
  const wrong = ok(await paddy(clerk, { gross_kg: 2000, reading_id: r1, price_per_kg: 70000 }).select().single());
  const right = ok(await paddy(manager, { gross_kg: 2000, reading_id: r1, price_per_kg: 7000, replaces: wrong.id }).select().single());
  assert.deepEqual([right.weighed, right.reading_id], ['scale', r1]);
  assert.deepEqual(await buy({ gross_kg: 2500, reading_id: r1, replaces: right.id }, manager), ['typed', null, null]);
});

test('numbers nobody used are cleared away, a weight that was used stays', async () => {
  const scale = await connect('scale'), used = await weigh(scale, 700), unused = await weigh(scale, 800);
  await buy({ gross_kg: 700, reading_id: used });
  ok(await admin.sql(`update public.readings set at = now() - interval '2 days' where device_id = $1`, [scale.id]));
  await weigh(scale, 900);
  const left = ok(await owner.from('readings').select().eq('device_id', scale.id)).map((r) => r.id);
  assert.ok(left.includes(used) && !left.includes(unused));
});

test('a quality sheet belongs to one batch of this mill, has its own number, and is never rewritten', async () => {
  const batch = async (at = mill) => ok(await owner.from('milling_runs').insert({ mill_id: at.id, paddy_kg: 100, rice_kg: 60 }).select().single()).id;
  const sheet = (who, extra) => who.from('quality_sheets').insert({ mill_id: mill.id, water_pct: 13.8, broken_pct: 14, menir_pct: 0.4, ...extra });
  const run_id = await batch(), q = ok(await sheet(operator, { run_id, code: 'Q1' }).select().single());
  assert.match(q.code, /^Q\d{6}-\d+$/);
  refused(await sheet(operator, { run_id }), 'a second sheet for the same batch', '23505');
  refused(await sheet(operator, {}), 'a sheet of nothing', '23514');
  refused(await sheet(operator, { run_id: await batch(mill2) }), 'a batch of another mill', 'P0001');
  refused(await rival.from('quality_sheets').insert({ mill_id: mill3.id, run_id, water_pct: 13, broken_pct: 1, menir_pct: 0 }), 'a batch of another company', 'P0001');
  refused(await manager.from('quality_sheets').update({ broken_pct: 1 }).eq('id', q.id), 'better numbers afterwards', 'P0001');
  denied(await operator.from('quality_sheets').update({ deleted_at: now() }).eq('id', q.id).select(), 'the operator hides a bad sheet');
  denied(await clerk.from('quality_sheets').select());
  // sold with a sale of this mill only
  ok(await cast.sale(manager, { sheet_id: q.id }));
  refused(await rival.from('sales').insert({ mill_id: mill3.id, buyer_id: cast.buyer2.id, kg: 1, price_per_kg: 1, sheet_id: q.id }), 'the sheet of another company', 'P0001');
  // its photo
  const photo = (who) => who.from('files').insert({ org_id: cast.org, sheet_id: q.id, name: 'beras.jpg', type: 'image/jpeg', size: 10 });
  const { id } = ok(await photo(operator).select().single());
  for (const who of [clerk, accountant, viewer, rival]) refused(await photo(who), 'a photo from someone who does not measure', '42501');
  assert.equal(ok(await viewer.from('files').select().eq('id', id)).length, 1);
  for (const who of [clerk, rival]) denied(await who.from('files').select().eq('id', id));
  denied(await owner.from('files').update({ deleted_at: now() }).eq('id', id).select(), 'the photo of a sheet swapped');
});
