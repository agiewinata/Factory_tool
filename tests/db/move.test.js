// The move of file 13: farmers, buyers and advances that a whole company shared become the mill's own, and nothing is lost.
// Builds a database of its own as it was before that file, with records in it, and runs the rest. Run: npm run test:db
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
import { connection, loadEnv } from '../../scripts/db-connect.mjs';

loadEnv();
const address = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
const NAME = `giling_move_${Date.now().toString(36)}`;
const FILES = readdirSync('db').filter((f) => f.endsWith('.sql')).sort();
const at = (name) => { const url = new URL(address); url.pathname = `/${name}`; return new pg.Client(connection(url.href)); };
const run = async (files) => { for (const f of files) { await db.query('begin'); await db.query(readFileSync(`db/${f}`, 'utf8')); await db.query('commit'); } };

let main, db;
before(async () => {
  main = new pg.Client(connection(address));
  await main.connect();
  await main.query(`create database ${NAME}`);
  db = at(NAME);
  await db.connect();
  await run(FILES.filter((f) => f < '13'));
});
after(async () => { await db?.end(); await main?.query(`drop database if exists ${NAME}`); await main?.end(); });

const rows = async (sql, values) => (await db.query(sql, values)).rows;
const insert = async (table, row) => (await rows(`insert into public.${table} (${Object.keys(row)}) values (${Object.keys(row).map((_, i) => `$${i + 1}`)}) returning id`, Object.values(row)))[0].id;

test('people are copied to each mill where they have records, every record and every rupiah stays', async () => {
  const org_id = await insert('organizations', { name: 'PB Dua', approve_over_rp: 5000000 });
  const [a, b] = [await insert('mills', { org_id, name: 'A' }), await insert('mills', { org_id, name: 'B' })];
  const farmer = (name) => insert('farmers', { org_id, name, village: 'Desa', phone: '0812' });
  const both = await farmer('Pak Dua Pabrik'), onlyB = await farmer('Bu B'), quiet = await farmer('Pak Sepi');
  const shop = await insert('buyers', { org_id, name: 'Toko', kind: 'distributor' });
  const lend = (mill_id, farmer_id, amount_rp, kind = 'give') => insert('advances', { org_id, mill_id, farmer_id, amount_rp, kind });
  const buy = (mill_id, farmer_id, advance_rp = 0) => insert('paddy_purchases', { mill_id, farmer_id, gross_kg: 1000, moisture_pct: 20, price_per_kg: 8000, advance_rp });
  await lend(null, both, 3000000); // the company's own box, before each mill had one
  for (let i = 0; i < 3; i++) await buy(a, both);
  await buy(b, both, 1000000); // the advance of A paid off at B
  await buy(b, onlyB);
  const truck = await insert('gate_visits', { mill_id: b, plate: 'E 1', farmer_id: both });
  const order = await insert('orders', { mill_id: b, buyer_id: shop, kg: 100 });
  await insert('sales', { mill_id: a, buyer_id: shop, kg: 50, price_per_kg: 15000 });
  await insert('sales', { mill_id: a, buyer_id: shop, kg: 50, price_per_kg: 15000 });
  await insert('sales', { mill_id: b, buyer_id: shop, kg: 60, price_per_kg: 15000, order_id: order });
  const sums = 'select (select sum(total_rp) from public.paddy_purchases) as bought, (select sum(total_rp) from public.sales) as sold, (select count(*) from public.gate_visits) as trucks';
  const [before] = await rows(sums);

  await run(FILES.filter((f) => f >= '13'));

  assert.deepEqual((await rows(sums))[0], before);
  const people = await rows('select f.id, f.name, m.name as mill, f.village, f.phone from public.farmers f join public.mills m on m.id = f.mill_id order by f.name, m.name');
  assert.deepEqual(people.map((p) => [p.name, p.mill, p.village, p.phone]), [['Bu B', 'B', 'Desa', '0812'], ['Pak Dua Pabrik', 'A', 'Desa', '0812'], ['Pak Dua Pabrik', 'B', 'Desa', '0812'], ['Pak Sepi', 'A', 'Desa', '0812']]);
  assert.deepEqual([people[1].id, people[0].id, people[3].id], [both, onlyB, quiet], 'who had the most records at a mill keeps their id there');
  assert.equal((await rows('select farmer_id from public.gate_visits where id = $1', [truck]))[0].farmer_id, people[2].id);
  assert.deepEqual((await rows('select m.name as mill, b.kind from public.buyers b join public.mills m on m.id = b.mill_id order by 1')).map((r) => [r.mill, r.kind]), [['A', 'distributor'], ['B', 'distributor']]);
  // no record points at a person of another mill
  for (const [table, who, list] of [['paddy_purchases', 'farmer_id', 'farmers'], ['gate_visits', 'farmer_id', 'farmers'], ['advances', 'farmer_id', 'farmers'], ['sales', 'buyer_id', 'buyers'], ['orders', 'buyer_id', 'buyers']]) {
    assert.deepEqual(await rows(`select r.id from public.${table} r join public.${list} p on p.id = r.${who} where p.mill_id <> r.mill_id`), [], table);
  }
  // Rp3 million lent, Rp1 million kept back at the other mill: still Rp2 million, and nobody is below zero
  const left = await rows('select f.mill_id, public.advance_left(f.id)::int as rp from public.farmers f where f.name = $1', ['Pak Dua Pabrik']);
  assert.deepEqual(new Map(left.map((r) => [r.mill_id, r.rp])), new Map([[a, 2000000], [b, 0]]));
  assert.deepEqual((await rows('select approve_over_rp::int as rp from public.mills')).map((r) => r.rp), [5000000, 5000000]);
  // the checks are back on
  await assert.rejects(db.query('update public.sales set kg = 1'), /tidak bisa diubah/);
});
