// The same attacks on every table, so that no table can miss a rule. Every attack must fail.
// Needs a database on which `npm run db:setup` ran. Run: npm run test:db (SHOW=1 prints every refusal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as } from './helpers/as-person.js';
import { now, ok, refused, twoCompanies } from './helpers/two-companies.js';

// Who may read, add, and change (pay, close, hide) at a mill: o owner, m manager, c gate clerk, p operator, a accountant, v viewer.
const MAY = {
  mills: ['ompav', 'o', 'o'], // the clerk of this test works at one mill, so a new one stays hidden
  farmers: ['omcpav', 'omcp', 'om'],
  buyers: ['omav', 'om', 'om'],
  machines: ['omcpav', 'om', 'omp'],
  permits: ['omav', 'om', 'om'],
  gate_visits: ['omcav', 'omc', 'omc'],
  paddy_purchases: ['omcav', 'omc', 'om'],
  milling_runs: ['ompav', 'omp', 'om'],
  orders: ['ompav', 'om', 'om'],
  sales: ['omav', 'om', 'oma'],
  stock_adjustments: ['ompav', 'om', 'om'],
  expenses: ['omav', 'oma', 'om'],
  advances: ['omcav', 'om', 'om'],
  cash_counts: ['oma', 'oma', 'o'],
  notices: ['omcpav', 'omcpa', 'omcpa'],
};

const WITHOUT_CHANGE_TIME = ['mills', 'farmers', 'buyers', 'machines', 'stock_adjustments']; // the others have updated_at

let cast, owner, clerk, rival, org, mill, mill2, org2, mill3, farmer2, staff;
/** A small valid record for each table, at this mill. */
let recordsAt;
before(async () => {
  cast = await twoCompanies('t');
  ({ owner, clerk, rival, org, mill, mill2, org2, mill3, farmer2 } = cast);
  staff = { o: owner, m: cast.manager, c: clerk, p: cast.operator, a: cast.accountant, v: cast.viewer, rival, nobody: as('') };
  const org_id = org;
  const people = new Map([[mill.id, [cast.farmer.id, cast.buyer.id]], [mill2.id, [(await cast.newFarmer('Pak Dua', mill2)).id, (await cast.newBuyer('Toko Dua', mill2)).id]]]);
  recordsAt = ({ id: mill_id }, [farmer_id, buyer_id] = people.get(mill_id)) => ({
    mills: { org_id, name: 'Pabrik' }, farmers: { mill_id, name: 'Pak Uji' }, buyers: { mill_id, name: 'Toko Uji' }, machines: { mill_id, name: 'Mesin' },
    permits: { org_id, mill_id, kind: 'other', name: 'Izin' }, gate_visits: { mill_id, plate: 'E 1 X', farmer_id },
    paddy_purchases: { mill_id, farmer_id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000 }, milling_runs: { mill_id, farmer_id, paddy_kg: 100, rice_kg: 60 },
    orders: { mill_id, buyer_id, kg: 5 }, sales: { mill_id, buyer_id, kg: 5, price_per_kg: 12000 }, stock_adjustments: { mill_id, item: 'rice', kg: 5 },
    expenses: { mill_id, kind: 'other', amount_rp: 5 }, advances: { farmer_id, mill_id, amount_rp: 5 }, cash_counts: { mill_id, counted_rp: 5 }, notices: { mill_id, kind: 'alert', body: 'Belt mesin retak' },
  });
});
after(() => cast?.finish());

test('every role reads, adds and changes exactly what its job needs, on every table', async () => {
  for (const [table, row] of Object.entries(recordsAt(mill))) {
    const { id } = ok(await owner.from(table).insert(row).select().single());
    const [read, add, change] = MAY[table];
    for (const [key, who] of Object.entries(staff)) {
      const what = (verb, may) => `${key} ${may ? 'cannot' : 'can'} ${verb} ${table}`;
      assert.equal(ok(await who.from(table).select('id').eq('id', id)).length, Number(read.includes(key)), what('read', read.includes(key)));
      const added = await who.from(table).insert(row);
      if (add.includes(key)) assert.ifError(added.error); else refused(added, what('add to', false), '42501');
      // a change that changes nothing: only the row rule can stop it
      assert.equal(ok(await who.from(table).update({ deleted_at: null }).eq('id', id).select('id')).length, Number(change.includes(key)), what('change', change.includes(key)));
    }
  }
});

test('the gate clerk of one mill reads, adds and changes nothing at another mill', async () => {
  for (const [table, row] of Object.entries(recordsAt(mill2)).filter(([t]) => t !== 'mills')) {
    const { id } = ok(await owner.from(table).insert(row).select().single());
    assert.deepEqual(ok(await clerk.from(table).select().eq('id', id)), [], `clerk reads ${table} of another mill`);
    refused(await clerk.from(table).insert(row), `clerk adds to ${table} of another mill`, '42501');
    assert.deepEqual(ok(await clerk.from(table).update({ deleted_at: null }).eq('id', id).select()), [], `clerk changes ${table} of another mill`);
  }
  assert.deepEqual(ok(await clerk.from('mills').select('id')), [{ id: mill.id }]);
});

test('on every table: who, when and where cannot be faked or changed, and every change is written down', async () => {
  for (const [table, row] of Object.entries(recordsAt(mill))) {
    const timed = !WITHOUT_CHANGE_TIME.includes(table);
    const r = ok(await owner.from(table).insert({ ...row, created_by: rival.id, ...(timed && { updated_at: '2001-01-01' }) }).select().single());
    assert.equal(r.created_by, owner.id, `${table}: written in someone else's name`);
    if (timed) assert.ok(Date.parse(r.updated_at) > Date.now() - 60000, `${table}: faked change time`);

    const home = 'org_id' in row ? { org_id: org2 } : { mill_id: mill2.id };
    for (const fake of [{ id: crypto.randomUUID() }, { created_by: rival.id }, { created_by: null }, { created_at: '2020-01-01' }, home]) {
      const tried = await owner.from(table).update(fake).eq('id', r.id).select();
      refused(tried, `${table}: ${Object.keys(fake)} changed`);
      assert.ok(['P0001', '42501'].includes(tried.error.code), tried.error.message);
    }

    ok(await owner.from(table).update({ deleted_at: now() }).eq('id', r.id).select().single());
    const history = ok(await admin.from('audit_log').select().eq('row_id', r.id).order('id'));
    assert.deepEqual(history.map((h) => [h.table_name, h.action, h.user_id, h.org_id]), [[table, 'INSERT', owner.id, org], [table, 'UPDATE', owner.id, org]], `${table}: history`);
  }
});

test('records are never rewritten, never dated in the future, and never point at a rival\'s farmer', async () => {
  const numbers = { paddy_purchases: 'gross_kg', milling_runs: 'rice_kg', orders: 'kg', sales: 'kg', stock_adjustments: 'kg', expenses: 'amount_rp', advances: 'amount_rp', cash_counts: 'counted_rp', gate_visits: 'plate', notices: 'body' };
  const records = recordsAt(mill);
  for (const [table, column] of Object.entries(numbers)) {
    const { id } = ok(await owner.from(table).insert(records[table]).select().single());
    refused(await owner.from(table).update({ [column]: '4' }).eq('id', id), `${table}.${column} rewritten`, 'P0001');
    ok(await owner.from(table).update({ deleted_at: now() }).eq('id', id));
    refused(await owner.from(table).update({ deleted_at: null }).eq('id', id), `hidden ${table} brought back`, 'P0001');
    if (table !== 'cash_counts') refused(await owner.from(table).insert({ ...records[table], created_at: '2099-01-01' }), `${table} dated in the future`, 'P0001');
  }
  // nor at a farmer or buyer of another mill of the same company
  const { farmer_id, buyer_id } = { ...recordsAt(mill2).advances, ...recordsAt(mill2).sales };
  for (const table of ['gate_visits', 'paddy_purchases', 'milling_runs', 'advances']) {
    for (const id of [farmer2.id, farmer_id]) refused(await owner.from(table).insert({ ...records[table], farmer_id: id }), `${table} for a farmer of another mill`, 'P0001');
  }
  for (const table of ['orders', 'sales']) refused(await owner.from(table).insert({ ...records[table], buyer_id }), `${table} for a buyer of another mill`, 'P0001');
});

test('changes to the company, the team and the tax details are written down too', async () => {
  ok(await owner.from('organizations').update({ name: 'PB Winata Baru' }).eq('id', org));
  ok(await owner.from('tax_settings').update({ pph21_monthly: 7 }).eq('org_id', org));
  const m = ok(await owner.from('memberships').insert({ org_id: org, email: cast.mail('new'), role: 'viewer' }).select().single());
  ok(await owner.from('memberships').delete().eq('id', m.id));
  const history = async (id, table) => ok(await admin.from('audit_log').select().eq('row_id', id).eq('table_name', table).order('id')).map((h) => `${h.action} ${h.user_id === owner.id}`);
  assert.deepEqual(await history(org, 'organizations'), ['INSERT true', 'UPDATE true']);
  assert.deepEqual(await history(org, 'tax_settings'), ['INSERT true', 'UPDATE true']);
  assert.deepEqual(await history(m.id, 'memberships'), ['INSERT true', 'DELETE true']);
});
