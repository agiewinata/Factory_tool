// Attacks on scale photos, the history of changes, permits and tax. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as } from './helpers/as-person.js';
import { day, denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

const nobody = as('');
let cast, mail, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, buyer, org2, mill3, newFarmer, paddy, sale;
before(async () => {
  cast = await twoCompanies('p');
  ({ mail, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, buyer, org2, mill3, newFarmer, paddy, sale } = cast);
});
after(() => cast?.finish());

/** A made-up JPEG of this many bytes, the way Postgres writes bytes: \\xffd8... */
const jpeg = (size = 2000) => `\\x${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 6, 1), Buffer.from([0xff, 0xd9])]).toString('hex')}`;
const photoOf = (m, id = crypto.randomUUID()) => `${m.id}/${id}.jpg`;
const send = (who, path, data = jpeg()) => who.from('scale_photos').insert({ path, data });

// ------------------------------------------------------------ scale photos

test('scale photos: only your own mill, never swapped, never read by outsiders', async () => {
  const id = crypto.randomUUID();
  const path = photoOf(mill, id);
  ok(await send(clerk, path));
  refused(await send(clerk, path, jpeg(50)), 'photo sent twice with other contents', '23505');
  assert.deepEqual(ok(await clerk.from('scale_photos').select().eq('path', path).single()).data, jpeg(), 'photo replaced');
  refused(await send(clerk, photoOf(mill2)), 'clerk sent a photo to another mill', '42501');
  for (const who of [rival, operator, accountant, viewer, nobody]) refused(await send(who, photoOf(mill)), 'photo sent by someone who may not', '42501');
  for (const trick of [`${mill.id}/../${mill3.id}/${id}.jpg`, `${mill.id}/${id}.html`, `${mill.id}/${id}.jpg/x`, `/${path}`, ` ${path}`, `${path}\n`, path.toUpperCase(), `${mill.id}/photo.jpg`, '', 'x'.repeat(5000)]) {
    refused(await send(clerk, trick), `photo sent as ${trick.slice(0, 60)}`, '42501');
  }
  refused(await send(clerk, photoOf(mill), '\\x' + Buffer.from('<script>alert(1)</script>').toString('hex')), 'a web page sent as a photo', '23514');
  refused(await send(clerk, photoOf(mill), '\\x'), 'an empty photo', '23514');
  refused(await send(clerk, photoOf(mill), jpeg(400001)), 'a huge photo', '23514');
  ok(await send(clerk, photoOf(mill), jpeg(400000)));
  // who sent it, and when, is written by the database
  refused(await clerk.from('scale_photos').insert({ path: photoOf(mill), data: jpeg(), created_by: owner.id }), 'photo sent in someone else\'s name', '42501');
  refused(await clerk.from('scale_photos').insert({ path: photoOf(mill), data: jpeg(), created_at: '2001-01-01' }), 'photo with a faked time', '42501');
  assert.equal(ok(await viewer.from('scale_photos').select().eq('path', path).single()).created_by, clerk.id);
  for (const who of [rival, operator, nobody]) assert.deepEqual(ok(await who.from('scale_photos').select()), [], 'photo read by someone who may not');
  // nobody swaps, moves or removes one, not even the owner of the company
  for (const who of [clerk, owner, rival]) {
    refused(await who.from('scale_photos').update({ data: jpeg(50) }).eq('path', path), 'photo swapped', '42501');
    refused(await who.from('scale_photos').update({ path: photoOf(mill) }).eq('path', path), 'photo moved', '42501');
    refused(await who.from('scale_photos').delete().eq('path', path), 'photo removed', '42501');
  }
});

test('scale photos: a photo kept in file storage has a row without data, under the same rules', async () => {
  const path = photoOf(mill);
  ok(await send(clerk, path, null));
  assert.equal(ok(await viewer.from('scale_photos').select().eq('path', path).single()).data, null);
  for (const who of [rival, operator, nobody]) assert.deepEqual(ok(await who.from('scale_photos').select().eq('path', path)), []);
  refused(await send(rival, photoOf(mill), null), 'rival made a photo row', '42501');
});

test('a purchase points at its own photo, which must be there, and a mill can require one', async () => {
  const id = crypto.randomUUID();
  const path = photoOf(mill, id);
  ok(await send(clerk, path));
  ok(await paddy(clerk, { id, photo: path }));
  refused(await paddy(clerk, { id: crypto.randomUUID(), photo: path }), 'purchase pointing at another purchase\'s photo');
  const none = crypto.randomUUID();
  const r = await paddy(clerk, { id: none, photo: photoOf(mill, none) });
  refused(r, 'purchase pointing at a photo that was never sent');
  assert.equal(r.error.hint, 'no_photo');
  refused(await owner.from('paddy_purchases').update({ photo: null }).eq('id', id).select(), 'photo taken off a purchase');
  // only the owner switches the rule
  denied(await manager.from('mills').update({ need_photo: true }).eq('id', mill.id).select(), 'manager switched the photo rule');
  ok(await owner.from('mills').update({ need_photo: true }).eq('id', mill.id).select().single());
  try {
    const bare = await paddy(clerk);
    refused(bare, 'purchase without a photo where one is required');
    assert.equal(bare.error.hint, 'need_photo');
  } finally { ok(await owner.from('mills').update({ need_photo: false }).eq('id', mill.id).select().single()); }
});

// ------------------------------------------------------------ who changed what

test('who changed what: only the owner sees it, and never phone numbers or villages', async () => {
  const f = ok(await owner.from('farmers').insert({ org_id: org, name: 'Pak Jejak', phone: '081234567890', village: 'Desa Rahasia' }).select().single());
  const p = ok(await paddy(clerk, { farmer_id: f.id, gross_kg: 77 }).select().single());
  ok(await manager.from('paddy_purchases').update({ deleted_at: now() }).eq('id', p.id).select().single());
  const rows = ok(await owner.from('activity').select().eq('row_id', p.id).order('at'));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].email, mail('clerk'));
  assert.equal(rows[1].email, mail('manager'));
  assert.deepEqual(rows[1].changed, ['deleted_at']);
  assert.equal(Number(rows[0].fields.gross_kg), 77);
  const fr = ok(await owner.from('activity').select().eq('row_id', f.id));
  assert.ok(fr.length && !JSON.stringify(fr).includes('0812345') && !JSON.stringify(fr).includes('Rahasia'), 'phone or village shown');
  for (const c of [manager, accountant, clerk, viewer, operator, rival, nobody]) denied(await c.from('activity').select().eq('row_id', p.id), 'someone other than the owner read the change history');
  denied(await rival.from('activity').select().eq('org_id', org), 'rival reads change history');
  // staff names: the owner, manager and accountant see them; others do not
  assert.ok(ok(await manager.from('org_people').select().eq('org_id', org)).some((x) => x.email === mail('clerk')));
  for (const c of [clerk, viewer, operator, rival, nobody]) denied(await c.from('org_people').select().eq('org_id', org), 'staff list leaked');
  refused(await owner.from('audit_log').select(), 'raw change history readable');
});

// ------------------------------------------------------------ permits and tax

test('permits: only owner and manager add or hide them, never edited, never another company\'s', async () => {
  const a = ok(await owner.from('permits').insert({ org_id: org, kind: 'nib', name: 'NIB' }).select().single());
  const b = ok(await manager.from('permits').insert({ org_id: org, mill_id: mill.id, kind: 'scale', name: 'Tera ulang', expires_on: day(30) }).select().single());
  for (const c of [clerk, operator, accountant, viewer, rival]) refused(await c.from('permits').insert({ org_id: org, kind: 'other', name: 'x' }).select(), 'a permit added by someone who may not');
  // reading: accountant and viewer yes; clerk, operator, rival, no login: no
  for (const c of [accountant, viewer]) assert.equal(ok(await c.from('permits').select('id').in('id', [a.id, b.id])).length, 2);
  for (const c of [clerk, operator, rival, nobody]) denied(await c.from('permits').select('id').in('id', [a.id, b.id]), 'permits read by someone who may not');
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
  for (const c of [viewer, accountant, clerk, rival]) denied(await c.from('permits').update({ deleted_at: now() }).eq('id', b.id).select(), 'permit hidden by someone who may not');
  ok(await manager.from('permits').update({ deleted_at: now() }).eq('id', b.id).select().single());
  const long = ok(await admin.from('permits').insert({ org_id: org, kind: 'other', name: 'Lama sekali', deleted_at: new Date(Date.now() - 6 * 60000).toISOString() }).select().single());
  refused(await owner.from('permits').update({ deleted_at: null }).eq('id', long.id).select(), 'hidden permit brought back');
  denied(await owner.from('permits').delete().eq('id', a.id).select(), 'permit deleted for good');
  assert.equal(ok(await admin.from('permits').select('id').eq('id', a.id)).length, 1);
});

test('permits: one login cannot flood a company with them', async () => {
  const have = ok(await admin.from('permits').select('id').eq('org_id', org).isNull('deleted_at')).length;
  ok(await admin.from('permits').insert(Array.from({ length: 299 - have }, (_, i) => ({ org_id: org, kind: 'other', name: 'Isi ' + i }))));
  ok(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'Ke-300' }).select().single());
  refused(await owner.from('permits').insert({ org_id: org, kind: 'other', name: 'Ke-301' }).select(), 'more than 300 permits');
  ok(await admin.from('permits').update({ deleted_at: now() }).eq('org_id', org).like('name', 'Isi %'));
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
  ok(await owner.from('sales').update({ deleted_at: now() }).eq('id', ok(await owner.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, item: 'rice', kg: 999, price_per_kg: 9999 }).select().single()).id).select());
  const after = ok(await owner.from('monthly_turnover').select().eq('org_id', org).eq('month', month))[0];
  assert.equal(Number(after.total_rp) - Number(before?.total_rp || 0), Number(s1.total_rp) + Number(s2.total_rp));
  assert.equal(Number(after.other_rp) - Number(before?.other_rp || 0), Number(s2.total_rp));
  for (const c of [accountant, viewer, manager]) assert.deepEqual(ok(await c.from('monthly_turnover').select().eq('org_id', org).eq('month', month))[0], after);
  for (const c of [clerk, operator, rival, nobody]) denied(await c.from('monthly_turnover').select().eq('org_id', org), 'sales totals leaked');
  refused(await owner.from('monthly_turnover').insert({ org_id: org, month, total_rp: 1 }), 'sales totals written');
});
