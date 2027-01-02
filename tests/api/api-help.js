// Shared by the API tests: a person with a browser (cookies and all), made-up companies, and a direct line to the database.
import pg from 'pg';
import { randomUUID as uuid } from 'node:crypto';

export { uuid };
try { process.loadEnvFile(new URL('../../.env', import.meta.url)); } catch { /* then the values come from outside */ }
export const APP = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
export const PASSWORD = 'kata sandi 123';
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, allowExitOnIdle: true });
export const sql = async (text, values) => (await db.query(text, values)).rows;
export const today = (plus = 0) => new Date(Date.now() + 7 * 3600e3 + plus * 864e5).toISOString().slice(0, 10);

let device = Math.floor(Math.random() * 60000);
/** Someone with a browser of their own: keeps cookies, and has its own internet address (tries are counted per address). */
export class Person {
  constructor(email = '') {
    this.email = email;
    this.cookies = new Map();
    device++;
    this.ip = `10.${process.pid % 250}.${device >> 8 & 255}.${device & 255}`;
  }
  cookie() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }
  /** Any request. Gives { status, data, headers }. */
  async ask(method, path, body, headers = {}) {
    const raw = body instanceof Uint8Array || typeof body === 'string';
    const response = await fetch(path.startsWith('http') ? path : APP + path, {
      method, redirect: 'manual', body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      headers: { 'x-forwarded-for': this.ip, ...(method === 'GET' ? {} : { origin: APP }), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(this.cookies.size ? { cookie: this.cookie() } : {}), ...headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = line.match(/^([^=]+)=([^;]*)/);
      if (/max-age=0/i.test(line) || !value) this.cookies.delete(name); else this.cookies.set(name, value);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const json = /json/.test(response.headers.get('content-type') || '');
    return { status: response.status, headers: response.headers, text: bytes.toString('latin1'), data: json ? JSON.parse(bytes.toString('utf8') || 'null') : bytes };
  }
  get(path, headers) { return this.ask('GET', path, undefined, headers); }
  post(path, body, headers) { return this.ask('POST', path, body, headers); }
  patch(path, body, headers) { return this.ask('PATCH', path, body, headers); }
  del(path) { return this.ask('DELETE', path); }
  signIn(password = PASSWORD) { return this.post('/api/auth/sign-in/email', { email: this.email, password }); }
  sync(org, since, more) {
    const q = new URLSearchParams({ org, ...(since ? { since: JSON.stringify(since) } : {}), ...(more ? { more: JSON.stringify(more) } : {}) });
    return this.get('/api/sync?' + q);
  }
}

/** A signed-in person with a confirmed address (confirmed directly in the database, to be quick). */
export async function someone(name) {
  const person = new Person(`${name}.${uuid().slice(0, 8)}@giling.test`.toLowerCase());
  await person.post('/api/auth/sign-up/email', { name: '', email: person.email, password: PASSWORD });
  await sql('update auth.users set email_verified = true where email = $1', [person.email]);
  const { status, data } = await person.signIn();
  if (status !== 200) throw new Error(`Could not sign in: ${status} ${JSON.stringify(data)}`);
  person.id = data.user.id;
  return person;
}

/** Who may start a company is a setting in the database. The tests open it, and finish() puts it back as it was. */
let before;
async function letAnyoneStart() {
  before ??= (await sql('select anyone_can_create_company as open from public.app_settings'))[0].open;
  await sql('update public.app_settings set anyone_can_create_company = true');
}
export async function finish() {
  if (before !== undefined) await sql('update public.app_settings set anyone_can_create_company = $1', [before]);
  await db.end();
}

/** A company with an owner, one mill, a farmer and a buyer. */
export async function company(name) {
  await letAnyoneStart();
  const owner = await someone(`owner-${name}`);
  const org = (await owner.post('/api/company', { name: `PB ${name}`, mill: 'Satu', capacity: 50 })).data.id;
  const mill = (await owner.sync(org)).data.mills[0].id;
  return { owner, org, mill, ...(await peopleAt(owner, mill)) };
}
/** What the records of a mill are about: a farmer, a buyer, and somebody whose paddy is milled for a fee, with a big lot that is milled for half. */
export async function peopleAt(owner, mill_id) {
  const add = async (feature, row) => {
    const { status, data } = await owner.post(`/api/${feature}`, { id: uuid(), mill_id, ...row });
    if (status !== 200) throw new Error(`${feature}: ${JSON.stringify(data)}`);
    return data.id;
  };
  const farmer = await add('farmers', { name: 'Pak Darto', village: 'Sukamaju', phone: '0812' }), buyer = await add('buyers', { name: 'Toko Sumber' }), lotOwner = await add('toll-owners', { name: 'Pak Oman', kind: 'farmer' });
  const terms = await add('toll-terms', { owner_id: lotOwner, ...TERMS }), lot = await add('toll-lots', { owner_id: lotOwner, paddy_kg: 100000 }), tollRun = await add('toll-runs', { lot_id: lot, paddy_kg: 50000, rice_kg: 28000 });
  return { farmer, buyer, lotOwner, terms, lot, tollRun };
}
const TERMS = { fee_how: 'paddy', fee_rp: 500, fee_pct: null, rice_pct: null, extras: 'mill' };
/** Gives someone new a job in the company. */
export async function staff({ owner, org, mill }, role) {
  const person = await someone(role);
  const { status, data } = await owner.post('/api/team', { org_id: org, email: person.email, role, mill_id: mill });
  if (status !== 200) throw new Error(`Could not add staff: ${JSON.stringify(data)}`);
  person.job = data.id;
  return person;
}

/** One good new record for every feature. */
export const samples = ({ org, mill, farmer, buyer, lotOwner, lot, tollRun }) => ({
  gate: { mill_id: mill, plate: 'E 1234 AB', farmer_id: farmer, arrived_at: new Date().toISOString() },
  purchases: { mill_id: mill, farmer_id: farmer, gate_visit_id: null, gross_kg: 5000, moisture_pct: 21.5, deduction_kg: 50, price_per_kg: 7500, advance_rp: 0 },
  milling: { mill_id: mill, farmer_id: null, paddy_kg: 1000, rice_kg: 620, broken_kg: 50, bran_kg: 80, husk_kg: 200, head_rice_pct: 81.5 },
  sales: { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 100, price_per_kg: 12900, order_id: null },
  stock: { mill_id: mill, item: 'paddy', kg: 40000, note: 'Stok awal' },
  expenses: { mill_id: mill, kind: 'diesel', amount_rp: 2000000, spent_on: today(), note: null },
  advances: { mill_id: mill, farmer_id: farmer, kind: 'give', amount_rp: 1500000, given_on: today(), note: null },
  orders: { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 8000, price_per_kg: 13000, due_on: today(6), note: null },
  cash: { mill_id: mill, counted_rp: 18500000, note: 'Pagi' },
  permits: { org_id: org, mill_id: null, kind: 'nib', name: 'NIB (OSS)', number: '9120', issued_on: null, expires_on: today(70), note: null },
  farmers: { mill_id: mill, name: 'Bu Sri' },
  buyers: { mill_id: mill, name: 'CV Beras', kind: 'distributor' },
  mills: { org_id: org, name: 'Dua', capacity_t_day: 30, need_photo: false },
  machines: { mill_id: mill, name: 'Pengering', service_every_days: 30 },
  notices: { mill_id: mill, kind: 'alert', topic: 'other', body: 'Ganti terpal', urgent: false, due_on: today(3) },
  'toll-owners': { mill_id: mill, name: 'Gudang Contoh', kind: 'bulog', phone: '0812' },
  'toll-terms': { mill_id: mill, owner_id: lotOwner, ...TERMS },
  'toll-lots': { mill_id: mill, owner_id: lotOwner, paddy_kg: 2000, moisture_pct: 14.2, sacks: 40, doc_no: 'DO-1', note: null },
  'toll-runs': { mill_id: mill, lot_id: lot, paddy_kg: 100, rice_kg: 56, broken_kg: 3, bran_kg: 9, husk_kg: 20 },
  'toll-outs': { mill_id: mill, lot_id: lot, item: 'rice', kg: 20, taken_by: 'Pak Oman' },
  'toll-fees': { mill_id: mill, lot_id: lot, amount_rp: 10000, how: 'cash' },
  quality: { mill_id: mill, run_id: null, toll_run_id: tollRun, water_pct: 13.6, broken_pct: 14.2, menir_pct: 0.4, polish_pct: 96, other_pct: 0.6, paddy_grains: 0, dirt_pct: 0, note: null },
  drying: { mill_id: mill, lot_id: null, how: 'machine', device_id: null, wet_kg: 6000, wet_pct: 23.5, note: null },
  plantings: { mill_id: mill, farmer_id: farmer, area_ha: 2.5, variety: 'Ciherang', planted_on: today(-60), harvest_on: today(40), expected_kg: 13000 },
  debts: { mill_id: mill, buyer_id: buyer, farmer_id: null, amount_rp: 5000000, since_on: today(-90), note: 'Dari buku lama' },
  devices: { mill_id: mill, kind: 'scale', name: 'Timbangan truk' },
});
/** A batch has one quality sheet, so each sheet that has to be saved needs a batch of its own. */
export async function sampleOf(c, feature) {
  const row = samples(c)[feature];
  return feature === 'quality' ? { ...row, toll_run_id: null, run_id: (await c.owner.post('/api/milling', { id: uuid(), ...samples(c).milling })).data.id } : row;
}
/** One allowed change for every feature (as the owner). */
const now = () => new Date().toISOString();
export const changes = {
  gate: () => ({ done_at: now() }), purchases: () => ({ paid: true }), milling: () => ({ deleted_at: now() }), sales: () => ({ paid: true }), stock: () => ({ deleted_at: now() }),
  expenses: () => ({ deleted_at: now() }), advances: () => ({ deleted_at: now() }), orders: () => ({ closed_at: now() }), cash: () => ({ deleted_at: now() }), permits: () => ({ deleted_at: now() }),
  farmers: () => ({ phone: null, village: null }), buyers: () => ({ phone: null }), mills: () => ({ het_per_kg: 13600 }), machines: () => ({ last_service_on: today() }), notices: () => ({ done_at: now() }),
  'toll-owners': () => ({ phone: null }), 'toll-lots': () => ({ closed_at: now() }), 'toll-runs': () => ({ deleted_at: now() }), 'toll-outs': () => ({ deleted_at: now() }), 'toll-fees': () => ({ deleted_at: now() }),
  quality: () => ({ deleted_at: now() }), drying: () => ({ dry_kg: 5300, dry_pct: 13.8, fuel: 'diesel', fuel_amount: 40, done_at: now() }), plantings: () => ({ called_at: now() }), debts: () => ({ paid: true }), devices: () => ({ deleted_at: now() }),
};
/** A picture that starts like a JPEG. */
export const jpeg = (size = 2000, fill = 7) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4, fill)]);
