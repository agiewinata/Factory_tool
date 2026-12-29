// Two mills of one company: each has its own data, and people of one mill never see the other. Also the older numbers (books, history),
// warnings and reports, documents, and records that waited for a signal. Against the running app (see api-help.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { changes, company, jpeg, samples, someone, sql, staff, today, uuid, finish } from './api-help.js';

let c, two, manager, clerk, other; // `two` is the second mill, with a manager (`other`) and records of its own
const YEAR = Number(today().slice(0, 4)), PDF = Buffer.from('%PDF-1.4\n%%EOF');
const ok = async (answer, what = '') => { const { status, data } = await answer; assert.equal(status, 200, `${what} ${JSON.stringify(data)}`); return data; };
const document = (who, id, about, file = PDF, type = 'application/pdf') => who.ask('PUT', `/api/files/${id}?org=${c.org}&${new URLSearchParams(about)}`, file, { 'content-type': type });

before(async () => {
  c = await company('Dua');
  const mill = (await ok(c.owner.post('/api/mills', { id: uuid(), org_id: c.org, name: 'Dua', capacity_t_day: 20 }))).id;
  const [farmer, buyer] = [(await ok(c.owner.post('/api/farmers', { id: uuid(), mill_id: mill, name: 'Pak Oding' }))).id, (await ok(c.owner.post('/api/buyers', { id: uuid(), mill_id: mill, name: 'Toko Tini' }))).id];
  two = { ...c, mill, farmer, buyer };
  [manager, clerk, other] = [await staff(c, 'manager'), await staff(c, 'clerk'), await staff(two, 'manager')];
});
after(finish);

test('someone of one mill gets nothing of the other, and cannot write or change anything there', async () => {
  const rows = samples(two), saved = {};
  for (const f of ['gate', 'purchases', 'milling', 'sales', 'stock', 'expenses', 'advances', 'orders', 'cash', 'machines', 'notices']) saved[f] = await ok(c.owner.post(`/api/${f}`, { id: uuid(), ...rows[f] }), f);
  await ok(c.owner.post('/api/purchases', { id: uuid(), ...samples(c).purchases }));
  const seen = await ok(manager.sync(c.org));
  assert.deepEqual(seen.mills.map((m) => m.name), ['Satu']);
  const text = JSON.stringify(seen);
  for (const id of [two.mill, two.farmer, two.buyer, ...Object.values(saved).map((r) => r.id)]) assert.ok(!text.includes(id), 'nothing of the other mill');
  assert.ok(seen.buys.length && seen.farmers.length && seen.sold.length, 'their own mill is there');
  const books = await ok(manager.get(`/api/books?org=${c.org}&year=${YEAR}`));
  assert.ok(books.days.length && ![...books.days, ...books.costs, ...books.money].some((r) => r.mill_id === two.mill));
  for (const kind of ['buys', 'runs', 'sales']) assert.deepEqual(await ok(manager.get(`/api/history?mill=${two.mill}&kind=${kind}&year=${YEAR}`)), { rows: [], more: null });
  for (const [f, { id }] of Object.entries(saved)) {
    assert.ok([400, 403].includes((await manager.post(`/api/${f}`, rows[f])).status), `adds ${f}`);
    if (changes[f]) assert.equal((await manager.patch(`/api/${f}?id=${id}`, changes[f]())).status, 403, `changes ${f}`);
  }
  for (const [f, row] of [['farmers', { mill_id: two.mill, name: 'X' }], ['buyers', { mill_id: two.mill, name: 'X' }]]) assert.equal((await manager.post(`/api/${f}`, row)).status, 403, f);
  assert.equal((await manager.patch(`/api/farmers?id=${two.farmer}`, { phone: '1' })).status, 403);
  assert.deepEqual((await ok(c.owner.sync(c.org))).mills.map((m) => m.name), ['Satu', 'Dua'], 'the owner sees both');
});

test('a farmer, buyer or order of one mill cannot be used at the other, not even by the owner', async () => {
  const order = await ok(c.owner.post('/api/orders', { id: uuid(), ...samples(c).orders })), t = samples(two);
  for (const [f, row] of [['purchases', { ...t.purchases, farmer_id: c.farmer }], ['milling', { ...t.milling, farmer_id: c.farmer }], ['gate', { ...t.gate, farmer_id: c.farmer }], ['advances', { ...t.advances, farmer_id: c.farmer }],
    ['sales', { ...t.sales, buyer_id: c.buyer }], ['sales', { ...t.sales, order_id: order.id }], ['orders', { ...t.orders, buyer_id: c.buyer }]]) assert.ok([400, 403].includes((await c.owner.post(`/api/${f}`, row)).status), f);
});

test('each mill has its own limit', async () => {
  await ok(c.owner.patch(`/api/mills?id=${c.mill}`, { approve_over_rp: 1000000 }));
  assert.equal((await ok(manager.post('/api/expenses', { id: uuid(), ...samples(c).expenses }))).approved_at, null);
  assert.ok((await ok(other.post('/api/expenses', { id: uuid(), ...samples(two).expenses }))).approved_at);
  assert.equal((await manager.patch(`/api/mills?id=${c.mill}`, { approve_over_rp: null })).status, 403);
  await ok(c.owner.patch(`/api/mills?id=${c.mill}`, { approve_over_rp: null }));
});

test('the books of a year add up to the records, and only show what someone may see', async () => {
  const big = await company('Buku'), { owner, mill } = big, s = samples(big);
  await ok(owner.post('/api/purchases', { id: uuid(), ...s.purchases, paid: true }));
  await ok(owner.post('/api/milling', { id: uuid(), ...s.milling }));
  await ok(owner.post('/api/sales', { id: uuid(), ...s.sales, paid: true }));
  await ok(owner.post('/api/sales', { id: uuid(), ...s.sales, item: 'bran', kg: 10, price_per_kg: 4000 }));
  await ok(owner.post('/api/expenses', { id: uuid(), ...s.expenses }));
  const month = Number(today().slice(5, 7)), books = await ok(owner.get(`/api/books?org=${big.org}&year=${YEAR}`));
  assert.deepEqual(books.days, [{ mill_id: mill, day: today(), buyKg: 4950, buyRp: 37125000, paddyKg: 1000, riceKg: 620, saleKg: 100, saleRp: 1290000, otherRp: 40000, costRp: 2000000 }]);
  assert.deepEqual(books.money, [{ mill_id: mill, month, sales: 1290000, paddy: 37125000, expenses: 2000000 }]);
  assert.deepEqual(books.costs, [{ mill_id: mill, month, kind: 'diesel', rp: 2000000 }]);
  assert.deepEqual((await ok(owner.get(`/api/books?org=${big.org}&year=${YEAR - 1}`))).days, []);
  const operator = await staff(big, 'operator');
  assert.deepEqual(Object.keys((await ok(operator.get(`/api/books?org=${big.org}&year=${YEAR}`))).days[0]), ['mill_id', 'day', 'paddyKg', 'riceKg'], 'an operator sees no money');
  for (const year of ['x', '1999', '2026.5', '']) assert.equal((await owner.get(`/api/books?org=${big.org}&year=${year}`)).status, 400, year);
});

test('history of a year: newest first, in pages, nothing of other years', async () => {
  const { owner, org, mill, farmer } = await company('Lama');
  await sql(`insert into public.paddy_purchases (mill_id, farmer_id, gross_kg, moisture_pct, price_per_kg, created_at)
    select $1, $2, 1000 + n, 22, 7500, make_timestamptz(${YEAR - 1}, 6, 1, 8, 0, 0, 'Asia/Jakarta') + n * interval '1 minute' from generate_series(1, 3200) n`, [mill, farmer]);
  const ask = (more) => ok(owner.get(`/api/history?${new URLSearchParams({ mill, kind: 'buys', year: YEAR - 1, ...more })}`));
  const first = await ask({}), second = await ask({ from: first.more });
  assert.deepEqual([first.rows.length, first.more, second.rows.length, second.more], [3000, 3000, 200, null]);
  assert.deepEqual([first.rows[0].gross_kg, second.rows.at(-1).gross_kg], [4200, 1001]);
  assert.deepEqual((await ok(owner.get(`/api/history?mill=${mill}&kind=buys&year=${YEAR - 2}`))).rows, []);
  assert.equal((await ok(owner.sync(org))).firstYear, YEAR - 1);
  for (const bad of ['kind=farmers', 'kind=buys&from=-1', 'kind=buys&from=1.5', "kind=buys'"]) assert.equal((await owner.get(`/api/history?mill=${mill}&year=${YEAR}&${bad}`)).status, 400, bad);
});

test('a warning is for everyone at the mill, a report only for its writer and the owner', async () => {
  const warning = await ok(clerk.post('/api/notices', { id: uuid(), ...samples(c).notices, body: 'Jalan ditutup sampai sore' }));
  const report = await ok(clerk.post('/api/notices', { id: uuid(), mill_id: c.mill, kind: 'report', topic: 'people', body: 'Timbangan dipakai orang luar' }));
  assert.equal(report.author, clerk.email.split('@')[0]);
  const notices = async (who) => (await ok(who.sync(c.org))).notices.map((n) => n.id);
  assert.deepEqual([await notices(manager), (await notices(other)).filter((id) => id === warning.id || id === report.id)], [[warning.id], []]);
  assert.ok((await notices(c.owner)).includes(report.id) && (await notices(clerk)).includes(report.id));
  // The writer cannot answer or close it, and the manager does not even know it is there.
  for (const [who, change] of [[clerk, { reply: 'ok' }], [clerk, { done_at: new Date().toISOString() }], [manager, { reply: 'ok' }], [manager, { deleted_at: new Date().toISOString() }]]) assert.equal((await who.patch(`/api/notices?id=${report.id}`, change)).status, 403);
  const answered = await ok(c.owner.patch(`/api/notices?id=${report.id}`, { reply: 'Saya cek besok', done_at: '2020-01-01T00:00:00Z' }));
  assert.ok(answered.replied_at && Date.now() - Date.parse(answered.done_at) < 60000 && answered.done_by === c.owner.email.split('@')[0]);
  assert.equal((await ok(clerk.sync(c.org))).notices.find((n) => n.id === report.id).reply, 'Saya cek besok');
  assert.equal((await ok(manager.patch(`/api/notices?id=${warning.id}`, { done_at: new Date().toISOString() }))).done_by, manager.email.split('@')[0]);
  for (const row of [{ kind: 'x' }, { topic: 'x' }, { body: ' ' }, { body: 'x'.repeat(1001) }, { reply: 'x' }, { author: 'x' }]) assert.equal((await clerk.post('/api/notices', { ...samples(c).notices, ...row })).status, 400, JSON.stringify(row).slice(0, 40));
});

test('documents: only with a permit someone may see, and only a real PDF or photo', async () => {
  const permit = (await ok(manager.post('/api/permits', { ...samples(c).permits, id: uuid(), mill_id: c.mill }))).id, id = uuid(), about = { permit, name: 'Tera.pdf' };
  const saved = await ok(document(manager, id, about));
  assert.deepEqual([saved.name, saved.size, saved.type], ['Tera.pdf', PDF.length, 'application/pdf']);
  assert.equal((await ok(document(manager, id, about, jpeg(), 'image/jpeg'))).type, 'application/pdf', 'sent again: the first one stays');
  const got = await manager.get(`/api/files/${id}`);
  assert.ok(PDF.equals(got.data));
  assert.deepEqual([got.headers.get('content-disposition'), got.headers.get('content-type'), got.headers.get('x-content-type-options')], ['attachment', 'application/pdf', 'nosniff']);
  assert.ok((await ok(manager.sync(c.org))).files.some((f) => f.id === id));
  const stranger = (await company('Asing')).owner;
  for (const who of [other, stranger, clerk]) {
    assert.equal((await who.get(`/api/files/${id}`)).status, 404);
    assert.equal((await document(who, uuid(), about)).status, 403);
    assert.equal((await who.patch(`/api/files?id=${id}`, { deleted_at: new Date().toISOString() })).status, 403);
    assert.ok(!(await ok(who.sync(c.org))).files.some((f) => f.id === id));
  }
  for (const [file, type] of [[Buffer.from('<html>'), 'application/pdf'], [PDF, 'image/jpeg'], [jpeg(), 'image/png'], [Buffer.alloc(0), 'application/pdf'], [PDF, 'text/html'], [Buffer.from('<svg/>'), 'image/svg+xml']]) assert.equal((await document(manager, uuid(), about, file, type)).status, 400, type);
  assert.equal((await document(manager, uuid(), about, jpeg(4000001), 'image/jpeg')).status, 413);
  assert.equal((await document(manager, uuid(), { ...about, name: '../../x' })).status, 400);
  assert.equal((await document(manager, uuid(), { permit, notice: uuid() })).status >= 400, true);
  for (let k = 0; k < 4; k++) await ok(document(manager, uuid(), about));
  assert.equal((await document(manager, uuid(), about)).status, 400, 'five is the most');
  await ok(manager.patch(`/api/files?id=${id}`, { deleted_at: new Date().toISOString() }));
  assert.equal((await manager.get(`/api/files/${id}`)).status, 404, 'taken off');
});

test('the photo of a report can only be added by its writer, and seen by them and the owner', async () => {
  const notice = (await ok(clerk.post('/api/notices', { id: uuid(), mill_id: c.mill, kind: 'report', topic: 'machine', body: 'Pemutih bunyi' }))).id, id = uuid(), about = { notice, name: 'Foto' };
  assert.equal((await document(manager, uuid(), about, jpeg(), 'image/jpeg')).status, 403);
  await ok(document(clerk, id, about, jpeg(), 'image/jpeg'));
  assert.deepEqual(await Promise.all([clerk, c.owner, manager, other].map(async (who) => (await who.get(`/api/files/${id}`)).status)), [200, 200, 404, 404]);
});

test('a record that waited for a signal keeps the time it was written, whatever the clock of the phone says', async () => {
  const hours = (n) => n * 3600, age = (r) => Math.round((Date.now() - Date.parse(r.created_at ?? r.arrived_at)) / 3600e3);
  for (const f of ['purchases', 'milling']) {
    const row = await ok((f === 'milling' ? manager : clerk).post(`/api/${f}`, { id: uuid(), ...samples(c)[f], age_s: hours(30) }), f);
    assert.equal(age(row), 30);
    assert.ok(Date.now() - Date.parse(row.sent_at) < 60000, 'and it shows when it arrived');
  }
  assert.equal(age(await ok(manager.post('/api/sales', { id: uuid(), ...samples(c).sales, kg: 10, age_s: hours(400 * 24) }))), 14 * 24, 'two weeks is the most');
  for (const bad of [-5, 'x', null, true]) assert.equal((await clerk.post('/api/purchases', { ...samples(c).purchases, age_s: bad })).status, 400, String(bad));
});

test('someone without a company has none of it', async () => {
  const nobody = await someone('nobody');
  assert.deepEqual((await nobody.get(`/api/books?org=${c.org}&year=${YEAR}`)).data.days, []);
  assert.deepEqual((await nobody.get(`/api/history?mill=${c.mill}&kind=buys&year=${YEAR}`)).data.rows, []);
  assert.equal((await nobody.post('/api/notices', samples(c).notices)).status, 403);
});
