// perf.mjs <app url> <database url> <old|new>: two years of one busy mill, then how long the first load and a check for news take.
import { gzipSync } from 'node:zlib'; import { randomUUID as uuid } from 'node:crypto';
import pgm from '../node_modules/pg/lib/index.js';
const [APP, DB, kind] = process.argv.slice(2), db = new pgm.Pool({ connectionString: DB }), sql = async (q, v) => (await db.query(q, v)).rows;
const mail = `ukur.${uuid().slice(0, 8)}@giling.test`, H = { 'content-type': 'application/json', origin: APP, 'x-forwarded-for': `10.9.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}` };
await sql('update public.app_settings set anyone_can_create_company = true');
await fetch(`${APP}/api/auth/sign-up/email`, { method: 'POST', headers: H, body: JSON.stringify({ name: '', email: mail, password: 'kata sandi 123' }) });
await sql('update auth.users set email_verified = true where email = $1', [mail]);
const signed = await fetch(`${APP}/api/auth/sign-in/email`, { method: 'POST', headers: H, body: JSON.stringify({ email: mail, password: 'kata sandi 123' }) });
const cookie = signed.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), get = (path) => fetch(APP + path, { headers: { ...H, cookie } });
const org = (await (await fetch(`${APP}/api/company`, { method: 'POST', headers: { ...H, cookie }, body: JSON.stringify({ name: 'Ukur', mill: 'Satu', capacity: 50 }) })).json()).id;
const [{ id: mill }] = await sql('select id from public.mills where org_id = $1', [org]);
const own = kind === 'old' ? ['org_id', org] : ['mill_id', mill];
await sql(`insert into public.farmers (${own[0]}, name) select $1, 'Petani ' || n from generate_series(1, 60) n`, [own[1]]);
await sql(`insert into public.buyers (${own[0]}, name) select $1, 'Pembeli ' || n from generate_series(1, 30) n`, [own[1]]);
const f = `(array(select id from public.farmers where ${own[0]} = $2))[1 + (n * 7 + d) % 60]`, b = `(array(select id from public.buyers where ${own[0]} = $2))[1 + (n * 5 + d) % 30]`, at = "now() - d * interval '1 day' - n * interval '20 minutes'";
const days = 'generate_series(0, 729) d';
await sql(`insert into public.paddy_purchases (mill_id, farmer_id, gross_kg, moisture_pct, price_per_kg, paid, created_at) select $1, ${f}, 3000 + n * 100, 22, 7500, d > 3, ${at} from ${days}, generate_series(1, 5) n`, [mill, own[1]]);
await sql(`insert into public.milling_runs (mill_id, farmer_id, paddy_kg, rice_kg, broken_kg, bran_kg, husk_kg, created_at) select $1, ${f}, 5000, 3100, 200, 400, 1000, ${at} from ${days}, generate_series(1, 3) n`, [mill, own[1]]);
await sql(`insert into public.sales (mill_id, buyer_id, item, kg, price_per_kg, paid, created_at) select $1, ${b}, 'rice', 2000, 12900, d > 3, ${at} from ${days}, generate_series(1, 4) n`, [mill, own[1]]);
await sql(`insert into public.gate_visits (mill_id, plate, farmer_id, arrived_at, done_at, created_at) select $1, 'T 1', ${f}, ${at}, ${at}, ${at} from ${days}, generate_series(1, 5) n`, [mill, own[1]]);
await sql(`insert into public.expenses (mill_id, kind, amount_rp, spent_on, approved_at, created_at) select $1, 'wages', 500000, current_date - d, now(), now() - d * interval '1 day' from ${days}`, [mill]);
const root = new pgm.Client({ host: '127.0.0.1', port: 5432, user: 'postgres', password: 'test', database: DB.split('/').at(-1) }); await root.connect();
await root.query('set session_replication_role = replica');
for (const t of ['paddy_purchases', 'milling_runs', 'sales', 'gate_visits', 'expenses']) await root.query(`update public.${t} set updated_at = created_at where mill_id = $1`, [mill]);
await root.query('vacuum analyze'); await root.end();
const med = (xs) => xs.sort((a, c) => a - c)[xs.length >> 1];
async function time(name, path, times = 25) {
  let text, all = [];
  for (let i = 0; i < times; i++) { const t = performance.now(); const r = await get(path); text = await r.text(); if (r.status !== 200) throw new Error(`${path} ${r.status} ${text}`); all.push(performance.now() - t); }
  console.log(name.padEnd(28), `${med(all).toFixed(0)} ms`, `${(text.length / 1024).toFixed(0)} KB`, `${(gzipSync(text).length / 1024).toFixed(0)} KB zipped`);
  return JSON.parse(text);
}
const full = await time('first load (90 days)', `/api/sync?org=${org}`);
const newest = Object.fromEntries(['buys', 'sales', 'runs', 'gate', 'expenses', 'advances', 'orders', 'cash', 'permits', ...(kind === 'new' ? ['notices', 'files'] : [])].filter((k) => full[k]?.length).map((k) => [k, Math.max(...full[k].map((r) => Date.parse(r.updated_at)))]).concat([['activity', full.activity[0]?.id ?? 0]]));
const quiet = await time('check for news, nothing new', `/api/sync?${new URLSearchParams({ org, since: JSON.stringify(newest) })}`, 40);
if (process.env.WHAT) console.log(Object.entries(quiet).map(([k, v]) => `${k}:${(JSON.stringify(v).length / 1024).toFixed(1)}`).join(' '));
if (kind === 'new') { await time('a year of totals', `/api/books?org=${org}&year=${new Date().getFullYear()}`); await time('a year of purchases', `/api/history?mill=${mill}&kind=buys&year=${new Date().getFullYear()}`, 10); }
await db.end();
import { writeFileSync } from 'node:fs'; writeFileSync(`perf/who-${kind}.txt`, mail);
