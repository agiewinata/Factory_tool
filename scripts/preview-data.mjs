// Makes preview/preview-data.json: the sample company of the demo (npm run demo). Run it again after a change in src/lib/demo.ts
// or in the tables. Needs a database (npm run db:setup) and the app (npm run dev). Run: node scripts/preview-data.mjs
import { writeFileSync } from 'node:fs';
import './ts-hooks.js';
import { Person, sql } from '../tests/api/api-help.js';

const { answerWith } = await import('../src/lib/api.ts');
const { makeDemo } = await import('../src/lib/demo.ts');
const { loadOrg } = await import('../src/lib/load.ts');
const { dayKey } = await import('../src/lib/model/time.ts');

const began = Date.now();
const owner = new Person(`preview-${Date.now()}@test.local`), password = 'preview-password-123';
await owner.post('/api/auth/sign-up/email', { name: '', email: owner.email, password });
await sql('update auth.users set email_verified = true where email = $1', [owner.email]);
const [{ before }] = await sql('select anyone_can_create_company as before from public.app_settings');
await sql('update public.app_settings set anyone_can_create_company = true');
await owner.signIn(password);

// The same code that makes the sample company in the app, asking the server from here instead of from a browser.
answerWith(async (path, { method = 'GET', query = {}, body }) => {
  const given = Object.entries(query).filter(([, value]) => value !== undefined);
  const { status, data } = await owner.ask(method, `/api/${path}?${new URLSearchParams(given)}`, body);
  if (status !== 200) throw new Error(`${method} ${path}: ${status} ${JSON.stringify(data)}`);
  return data;
});
// The sample is a whole day of work, so it is made as if it were seven in the evening, the last one that has passed.
const DAY = 86400000, realNow = Date.now, tonight = Date.parse(`${dayKey(realNow())}T19:00:00+07:00`), evening = tonight > realNow() ? tonight - DAY : tonight;
Date.now = () => evening;
const org = await makeDemo('id');
Date.now = realNow;
const data = await loadOrg(org);
const { data: me } = await owner.get('/api/me');
await sql('update public.app_settings set anyone_can_create_company = $1', [before]);

// Everything above was recorded by the owner in one second. In the sample a clerk records, and the owner looks and decides.
const clerk = { user_id: crypto.randomUUID(), email: 'kasir@contoh.id', name: 'Bu Rina' };
const DECIDES = new Set(['memberships', 'organizations', 'mills', 'machines']);
data.members.push({ ...data.members[0], id: crypto.randomUUID(), role: 'clerk', email: clerk.email, name: clerk.name });
data.people.push(clerk);
for (const list of [data.buys, data.owedBuys, data.runs, data.sales, data.owedSales, data.adj, data.expenses, data.advances, data.orders, data.cash, data.gate]) for (const row of list) row.created_by = clerk.user_id;
for (const row of [...data.expenses, ...data.advances]) row.created_at = row.approved_at = `${row.spent_on ?? row.given_on}T08:20:00+00:00`;
for (const change of data.activity) if (!DECIDES.has(change.table_name)) Object.assign(change, { user_id: clerk.user_id, email: clerk.email });

// The cash box was counted twice yesterday, with one purchase and one sale in between. Everything else that is paid was paid when it was recorded.
const yesterday = (time) => new Date(Date.parse(`${dayKey(evening - DAY)}T${time}:00+07:00`)).toISOString();
for (const row of [...data.buys, ...data.sales]) {
  if (Date.parse(row.created_at) >= began) row.created_at = yesterday('10:15');
  if (row.paid) row.paid_at = row.created_at;
}
const [opened, closed] = data.cash.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
opened.created_at = closed.since = yesterday('07:10');
closed.created_at = yesterday('17:25');

// What was filled in while making the sample happened at half past seven in the morning, whenever this ran.
const at = new Date(evening).toISOString(), morning = Date.parse(`${dayKey(at)}T07:30:00+07:00`);
const toMorning = (key, value) => (/(_at|^at|^since)$/.test(key) && Date.parse(value) >= began ? new Date(morning + Date.parse(value) - began).toISOString() : value);
const sample = JSON.stringify({ version: at, at, me, data }, toMorning).replaceAll(owner.email, 'pemilik@contoh.id'); // no test address in the demo
writeFileSync(process.argv[2] ?? 'preview/preview-data.json', sample);
console.log(`The sample: ${Math.round(sample.length / 1024)} KB, ${data.buys.length} purchases`);
process.exit(0);
