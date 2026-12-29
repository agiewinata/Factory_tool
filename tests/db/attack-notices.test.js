// Attacks on reports, warnings people write, their photos, and the documents of a permit. Also: a record that waited for signal.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as } from './helpers/as-person.js';
import { denied, now, ok, refused, twoCompanies } from './helpers/two-companies.js';

const nobody = as('');
let cast, owner, manager, clerk, operator, accountant, viewer, rival, org, org2, mill, mill2, mill3, newFarmer, paddy;
before(async () => {
  cast = await twoCompanies('n');
  ({ owner, manager, clerk, operator, accountant, viewer, rival, org, org2, mill, mill2, mill3, newFarmer, paddy } = cast);
});
after(() => cast?.finish());

const one = async (query) => ok(await query.select().single());
const write = (who, kind, extra = {}) => who.from('notices').insert({ mill_id: mill.id, kind, body: 'Belt mesin pemutih retak', ...extra });
const change = (who, id, values) => who.from('notices').update(values).eq('id', id).select();
const sees = async (who, table, id) => ok(await who.from(table).select('id').eq('id', id)).length === 1;

// ------------------------------------------------------------ reports and warnings

test('a report is only for its writer and the owner, also when it is about the manager', async () => {
  const r = await one(write(clerk, 'report', { topic: 'people', body: 'Manajer mengambil uang kas\nsetiap Sabtu', author: 'manager', reply: 'ya', done_at: now() }));
  assert.deepEqual([r.author, r.reply, r.done_at, r.created_by], [clerk.email.split('@')[0], null, null, clerk.id], 'the name, the answer or the end was made up');
  for (const who of [owner, clerk]) assert.ok(await sees(who, 'notices', r.id));
  for (const who of [manager, operator, accountant, viewer, rival, nobody]) {
    assert.ok(!(await sees(who, 'notices', r.id)), 'a report read by someone else');
    denied(await change(who, r.id, { reply: 'x' }), 'a report answered by someone else');
  }
  refused(await change(clerk, r.id, { reply: 'beres' }), 'the writer answered their own report', '42501');
  refused(await change(clerk, r.id, { done_at: now() }), 'the writer closed their own report', '42501');
  refused(await change(clerk, r.id, { body: 'Tidak ada apa-apa' }), 'a report rewritten', 'P0001');
  refused(await change(owner, r.id, { topic: 'other' }), 'a report rewritten by the owner', 'P0001');
  const [answered] = ok(await change(owner, r.id, { reply: 'Terima kasih, saya cek.', replied_at: '2001-01-01', done_at: '2001-01-01', done_by: 'clerk' }));
  assert.equal(answered.done_by, owner.email.split('@')[0]);
  for (const at of [answered.replied_at, answered.done_at]) assert.ok(Date.parse(at) > Date.now() - 60000, 'a faked time');
  assert.equal(ok(await clerk.from('notices').select().eq('id', r.id).single()).reply, 'Terima kasih, saya cek.');
  ok(await change(clerk, r.id, { deleted_at: now() }));
  refused(await change(owner, r.id, { deleted_at: null }), 'a report brought back', 'P0001');
});

test('a warning is for everyone at its mill: anyone there marks it done, only its writer or the boss takes it back', async () => {
  const w = await one(write(operator, 'alert', { urgent: true, due_on: '2026-12-31' }));
  for (const who of [owner, manager, clerk, operator, accountant, viewer]) assert.ok(await sees(who, 'notices', w.id));
  for (const who of [rival, nobody]) assert.ok(!(await sees(who, 'notices', w.id)));
  refused(await write(viewer, 'alert'), 'the viewer wrote a warning', '42501');
  refused(await write(clerk, 'alert', { mill_id: mill2.id }), 'a warning at a mill where the clerk does not work', '42501');
  refused(await write(rival, 'alert'), 'a rival wrote a warning', '42501');
  refused(await change(clerk, w.id, { deleted_at: now() }), 'the clerk took back a warning of the operator', '42501');
  refused(await change(owner, w.id, { reply: 'x' }), 'an answer on a warning', '42501');
  const [done] = ok(await change(clerk, w.id, { done_at: now() }));
  assert.equal(done.done_by, clerk.email.split('@')[0]);
  assert.equal(ok(await change(operator, w.id, { done_at: null }))[0].done_by, null, 'open again');
  ok(await change(manager, w.id, { deleted_at: now() }));
});

test('nothing odd fits in a report, and nobody floods a mill with them', async () => {
  for (const [extra, what] of [[{ body: ' ' }, 'nothing'], [{ body: 'x'.repeat(1001) }, 'a book'], [{ body: 'aman\u202etiadk' }, 'hidden direction characters'], [{ topic: 'gossip' }, 'an unknown topic'], [{ kind: 'order' }, 'an unknown kind']]) {
    refused(await write(clerk, 'report', extra), what);
  }
  const have = ok(await admin.from('notices').select('id').eq('mill_id', mill2.id)).length;
  ok(await operator.from('notices').insert(Array.from({ length: 200 - have }, () => ({ mill_id: mill2.id, kind: 'alert', body: 'x' }))));
  refused(await write(operator, 'alert', { mill_id: mill2.id }), 'more than 200 in a day', 'P0001');
});

// ------------------------------------------------------------ documents and photos

const bytes = (text) => `\\x${Buffer.from(text, 'latin1').toString('hex')}`;
const PDF = bytes('%PDF-1.7 izin'), JPEG = bytes('\xff\xd8\xff\xe0 foto');
/** A file and its bytes in one step, like the API does. */
const attach = (who, of, { type = 'application/pdf', data = PDF, ...extra } = {}) => who.sql(
  `with f as (insert into public.files (org_id, permit_id, notice_id, name, type, size) values ($1, $2, $3, $4, $5, 13) returning id) select id from f`,
  [extra.org_id ?? org, of.permit_id ?? null, of.notice_id ?? null, extra.name ?? 'Izin.pdf', type]);
const attachAll = async (who, of, { type = 'application/pdf', data = PDF } = {}) => who.sql(
  `do $do$ declare v uuid; begin
     insert into public.files (org_id, permit_id, notice_id, name, type, size) values ('${org}', ${of.permit_id ? `'${of.permit_id}'` : 'null'}, ${of.notice_id ? `'${of.notice_id}'` : 'null'}, 'x', '${type}', 13) returning id into v;
     insert into public.file_data (id, data) values (v, '${data}');
   end $do$`);

test('documents of a permit: who sees the permit sees them, who may add permits adds them', async () => {
  const own = await one(owner.from('permits').insert({ org_id: org, mill_id: mill2.id, kind: 'env', name: 'SPPL' }));
  const shared = await one(owner.from('permits').insert({ org_id: org, kind: 'nib', name: 'NIB' }));
  const at = { permit_id: own.id };
  ok(await attachAll(manager, at));
  const file = ok(await owner.from('files').select().eq('permit_id', own.id).single());
  for (const who of [owner, manager, accountant, viewer]) {
    assert.ok(await sees(who, 'files', file.id));
    assert.equal(ok(await who.from('file_data').select().eq('id', file.id).single()).data, PDF);
  }
  for (const who of [clerk, operator, rival, nobody]) {
    for (const table of ['files', 'file_data']) assert.ok(!(await sees(who, table, file.id)), `a document in ${table} read by someone who may not`);
    refused(await attach(who, at), 'a document added by someone who may not', '42501');
  }
  for (const who of [accountant, viewer]) refused(await attach(who, { permit_id: shared.id }), 'a document added by someone who only reads', '42501');
  refused(await attach(rival, at, { org_id: org2 }), 'a rival hung a document on our permit', '42501');
  refused(await attach(owner, at, { org_id: org2 }), 'a document in the books of another company', '42501');
  refused(await attach(owner, {}), 'a document of nothing', '42501');
  refused(await attachAll(owner, at, { data: bytes('<script>alert(1)</script>') }), 'a web page called a PDF', 'P0001');
  refused(await attachAll(owner, at, { type: 'image/jpeg' }), 'a PDF called a photo', 'P0001');
  refused(await attach(owner, at, { type: 'text/html' }), 'another kind of file', '23514');
  refused(await attach(owner, at, { name: '../../etc/passwd' }), 'a path as a name', '23514');
  // never changed or swapped, only taken off
  refused(await owner.from('files').update({ name: 'Lain.pdf' }).eq('id', file.id).select(), 'a document renamed', 'P0001');
  refused(await owner.from('files').update({ permit_id: shared.id }).eq('id', file.id).select(), 'a document moved', 'P0001');
  refused(await owner.from('file_data').update({ data: JPEG }).eq('id', file.id), 'a document swapped', '42501');
  refused(await owner.from('file_data').insert({ id: file.id, data: PDF }), 'bytes put behind an old document');
  denied(await viewer.from('files').update({ deleted_at: now() }).eq('id', file.id).select(), 'the viewer took a document off');
  ok(await manager.from('files').update({ deleted_at: now() }).eq('id', file.id).select().single());
  assert.deepEqual(ok(await owner.from('file_data').select('id').eq('id', file.id)), [], 'a document that was taken off is still read');
  for (let i = 0; i < 5; i++) ok(await attach(owner, { permit_id: shared.id }));
  refused(await attach(owner, { permit_id: shared.id }), 'a sixth document', 'P0001');
});

test('the photo of a report: added by its writer, seen by the owner, and it stays', async () => {
  const report = await one(write(clerk, 'report', { topic: 'machine' })), at = { notice_id: report.id }, photo = { type: 'image/jpeg', data: JPEG };
  for (const who of [manager, operator, rival, nobody]) refused(await attach(who, at, photo), 'a photo on someone else\'s report', '42501');
  refused(await attach(owner, at, photo), 'the owner added a photo to a report of the staff', '42501');
  ok(await attachAll(clerk, at, photo));
  const file = ok(await owner.from('files').select().eq('notice_id', report.id).single());
  for (const who of [manager, operator, viewer, rival]) assert.ok(!(await sees(who, 'files', file.id)), 'the photo of a report read by someone else');
  denied(await clerk.from('files').update({ deleted_at: now() }).eq('id', file.id).select(), 'the photo of a report taken off');
});

// ------------------------------------------------------------ written with no signal

test('a record of the staff keeps its own time for two weeks, and shows when it arrived', async () => {
  const f = await newFarmer('Pak Sinyal'), ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const late = await one(paddy(clerk, { farmer_id: f.id, created_at: ago(3), sent_at: ago(3) }));
  assert.ok(Date.now() - Date.parse(late.created_at) > 2.9 * 864e5 && Date.now() - Date.parse(late.sent_at) < 60000, 'the arrival was hidden');
  refused(await paddy(clerk, { farmer_id: f.id, created_at: ago(15) }), 'a record of the staff from more than two weeks ago', '42501');
  refused(await owner.from('paddy_purchases').update({ sent_at: ago(3) }).eq('id', late.id).select(), 'the arrival rewritten', 'P0001');
  ok(await operator.from('milling_runs').insert({ mill_id: mill.id, paddy_kg: 10, rice_kg: 5, created_at: ago(13) }));
});
