// Makes preview/preview-data.json: the sample company of the demo (npm run demo). Run it again after a change in src/lib/demo.ts
// or in the tables. Needs a database (npm run db:setup) and the app (npm run dev). Run: node scripts/preview-data.mjs
import { writeFileSync } from 'node:fs';
import './ts-hooks.js';
import { Person, sql } from '../tests/api/api-help.js';

const { answerWith } = await import('../src/lib/api.ts');
const { makeDemo } = await import('../src/lib/demo.ts');
const { loadOrg } = await import('../src/lib/load.ts');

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
const org = await makeDemo('id');
const data = await loadOrg(org);
const { data: me } = await owner.get('/api/me');
await sql('update public.app_settings set anyone_can_create_company = $1', [before]);

// The sample owner gets a made-up address, so no test address ends up in the demo.
const at = new Date().toISOString();
const sample = JSON.stringify({ version: at, at, me, data }).replaceAll(owner.email, 'pemilik@contoh.id');
writeFileSync(process.argv[2] ?? 'preview/preview-data.json', sample);
console.log(`The sample: ${Math.round(sample.length / 1024)} KB, ${data.buys.length} purchases`);
process.exit(0);
