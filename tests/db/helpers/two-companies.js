// The cast of the attack tests: one company with every kind of staff, and a rival company.
import assert from 'node:assert/strict';
import { cleanUp, newPerson, startCompany } from './as-person.js';

export const ok = (r) => { assert.ifError(r.error); return r.data; };
/** Refused with an error, or nothing came back. */
export const denied = (r, what = 'expected the database to refuse this') => assert.ok(r.error || (Array.isArray(r.data) && r.data.length === 0), what);
/** Refused with an error. SHOW=1 prints each refusal. */
export const refused = (r, what = 'expected an error', code) => {
  assert.ok(r.error, what);
  if (code) assert.equal(r.error.code, code, `${what}: ${r.error.message}`);
  if (process.env.SHOW) console.log('   refused:', what, '->', r.error.code, r.error.message);
};

export const now = () => new Date().toISOString();
/** The day in Jakarta, k days from now, like 2026-12-31. */
export const day = (k = 0) => new Date(Date.now() + 7 * 3600e3 + k * 864e5).toISOString().slice(0, 10);

/** Makes everyone and both companies. finish() removes it all again. */
export async function twoCompanies(prefix) {
  const run = prefix + Date.now().toString(36);
  const end = `-${run}@test.local`;
  const mail = (who) => who + end;
  const [owner, manager, clerk, operator, accountant, viewer, rival] = await Promise.all(['owner', 'manager', 'clerk', 'operator', 'accountant', 'viewer', 'rival'].map((w) => newPerson(mail(w))));

  const org = ok(await startCompany(owner, { p_name: 'PB Winata', p_mill_name: 'Indramayu', p_capacity: 60 }));
  const mill = ok(await owner.from('mills').select().eq('org_id', org).single());
  const mill2 = ok(await owner.from('mills').insert({ org_id: org, name: 'Subang', capacity_t_day: 40 }).select().single());
  ok(await owner.from('memberships').insert(['manager', 'clerk', 'operator', 'accountant', 'viewer'].map((role) => ({ org_id: org, email: mail(role), role, mill_id: role === 'clerk' ? mill.id : null }))));
  const farmer = ok(await owner.from('farmers').insert({ mill_id: mill.id, name: 'Pak Darto' }).select().single());
  const buyer = ok(await owner.from('buyers').insert({ mill_id: mill.id, name: 'CV Beras Makmur' }).select().single());

  const org2 = ok(await startCompany(rival, { p_name: 'Saingan', p_mill_name: 'Saingan' }));
  const mill3 = ok(await rival.from('mills').select().eq('org_id', org2).single());
  const farmer2 = ok(await rival.from('farmers').insert({ mill_id: mill3.id, name: 'Petani saingan' }).select().single());
  const buyer2 = ok(await rival.from('buyers').insert({ mill_id: mill3.id, name: 'Toko saingan' }).select().single());

  /** Someone new in the list of a mill (the first one, unless said otherwise). */
  const newFarmer = async (name, at = mill) => ok(await owner.from('farmers').insert({ mill_id: at.id, name }).select().single());
  const newBuyer = async (name, at = mill) => ok(await owner.from('buyers').insert({ mill_id: at.id, name }).select().single());
  /** A small paddy purchase, or sale, at the first mill; `extra` changes parts of it. Add .select().single() to get it back. */
  const paddy = (person, extra = {}) => person.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: farmer.id, gross_kg: 10, moisture_pct: 20, price_per_kg: 7000, ...extra });
  const sale = (person, extra = {}) => person.from('sales').insert({ mill_id: mill.id, buyer_id: buyer.id, kg: 10, price_per_kg: 12000, ...extra });
  /** Somebody else's paddy at this mill, with a fee agreed and half of it milled: 60,000 kg of rice to hand back, Rp 30,000,000 to pay. */
  const tollLot = async (at = mill, terms = {}, paddy_kg = 200000) => {
    const { id: owner_id } = ok(await owner.from('toll_owners').insert({ mill_id: at.id, name: 'Bu Titip' }).select().single());
    ok(await owner.from('toll_terms').insert({ mill_id: at.id, owner_id, fee_how: 'paddy', fee_rp: 300, ...terms }));
    const { id: lot_id } = ok(await owner.from('toll_lots').insert({ mill_id: at.id, owner_id, paddy_kg }).select().single());
    ok(await owner.from('toll_runs').insert({ mill_id: at.id, lot_id, paddy_kg: paddy_kg / 2, rice_kg: paddy_kg * 0.3, broken_kg: paddy_kg * 0.02, bran_kg: paddy_kg * 0.05, husk_kg: paddy_kg * 0.1 }));
    return { owner_id, lot_id };
  };

  return { tollLot, run, mail, owner, manager, clerk, operator, accountant, viewer, rival, org, mill, mill2, farmer, buyer, org2, mill3, farmer2, buyer2, newFarmer, newBuyer, paddy, sale, finish: () => cleanUp(end) };
}
