// Makes a separate sample company with 45 days of made-up records, so the app
// can be tried without typing anything. It never touches a real company.
import { api } from './api';
import { add, change } from './records';
import { uuid } from './sync';
import { dayKey, addDays } from './model';
import type { Id, Lang, OrgData } from './types';

type Row = Record<string, any>;

// mulberry32: a small, well-known random number generator, so the sample looks the same every time
function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export async function makeDemo(lang: Lang = 'id'): Promise<Id> {
  const r = rng(20261223);
  const pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number): number => a + r() * (b - a);
  const name = lang === 'id' ? 'Contoh: PB Sumber Rejeki' : 'Sample: PB Sumber Rejeki';
  const { id: orgId }: { id: Id } = await api('company', { method: 'POST', body: { name, mill: 'Indramayu', capacity: 60 } });
  const { mills: [mill], machines } = await api<OrgData>('sync', { query: { org: orgId } });
  await change('mills', mill.id, { lat: -6.3373, lon: 108.3258 });
  const me = (await api<OrgData>('sync', { query: { org: orgId } })).members[0];
  await change('memberships', me.id!, { name: lang === 'id' ? 'Pak Hadi' : 'Hadi' });
  const farmers = ['Pak Darto', 'Bu Sri', 'Pak Ujang', 'Bu Narti', 'Pak Asep', 'Pak Rahmat'].map((name, i) => ({
    id: uuid(), org_id: orgId, name, village: ['Lohbener', 'Jatibarang', 'Sindang', 'Kertasemaya', 'Lelea', 'Widasari'][i],
    quality: [64.5, 63.2, 62.6, 61.4, 59.2, 62.0][i], phone: i < 3 ? `0812 0000 000${i + 1}` : null,
  }));
  const buyers = [['Toko Sumber Rejeki', 'shop'], ['CV Beras Makmur', 'distributor'], ['Pasar Induk Cipinang', 'distributor']]
    .map(([name, kind]) => ({ id: uuid(), org_id: orgId, name, kind }));
  /** Shops pay in cash, the big buyers by bank transfer. */
  const paidBy = (buyer: Row) => ({ paid: true, paid_how: buyer.kind === 'shop' ? 'cash' : 'transfer' });
  await add('farmers', farmers.map(({ quality, ...f }) => f));
  await add('buyers', buyers);

  const now = Date.now();
  const days = 45;
  const buys: Row[] = [], runs: Row[] = [], sales: Row[] = [];
  let paddy = 7450, rice = 12800;
  const today = dayKey(now);
  const pad = (x: number) => String(x).padStart(2, '0');
  // k days ago, at hh:mm Jakarta time
  const stamp = (k: number, h: number, m: number): string => new Date(`${addDays(today, -k)}T${pad(h)}:${pad(m)}:00+07:00`).toISOString();
  for (let k = days - 1; k >= 0; k--) {
    paddy = Math.max(7100, Math.min(8200, paddy + Math.round(between(-90, 100) / 25) * 25));
    rice = Math.max(12300, Math.min(13400, rice + Math.round(between(-60, 70) / 50) * 50));
    if (k > 0 && r() < 0.08) continue; // a day off now and then
    const hours = [7, 8, 9, 10, 11, 13];
    for (let i = 0; i < 3 + Math.floor(r() * 2); i++) {
      const f = pick(farmers), gross = Math.round(between(3000, 8000));
      buys.push({ mill_id: mill.id, farmer_id: f.id, gross_kg: gross, moisture_pct: +between(18, 25).toFixed(1), deduction_kg: Math.round(gross * 0.01),
        price_per_kg: paddy + Math.round(between(-100, 100) / 25) * 25, paid: k > 2, created_at: stamp(k, pick(hours), Math.floor(r() * 60)) });
    }
    for (let i = 0; i < 2 + Math.floor(r() * 2); i++) {
      const f = pick(farmers), pk = Math.round(between(5000, 9000)), y = (f.quality + between(-1, 1)) / 100;
      runs.push({ mill_id: mill.id, farmer_id: f.id, paddy_kg: pk, rice_kg: Math.round(pk * y), broken_kg: Math.round(pk * 0.05), bran_kg: Math.round(pk * 0.08), husk_kg: Math.round(pk * 0.2),
        head_rice_pct: +between(79, 86).toFixed(1), broken_pct: +between(12, 18).toFixed(1), created_at: stamp(k, 9 + i * 3, Math.floor(r() * 60)) });
    }
    for (let i = 0; i < 1 + Math.floor(r() * 2); i++) {
      const buyer = pick(buyers);
      sales.push({ mill_id: mill.id, buyer_id: buyer.id, item: 'rice', kg: Math.round(between(6000, 9700)), price_per_kg: rice, ...(k > 7 ? paidBy(buyer) : {}), created_at: stamp(k, 14 + i, Math.floor(r() * 60)) });
    }
    if (r() < 0.3) sales.push({ mill_id: mill.id, buyer_id: buyers[2].id, item: 'bran', kg: Math.round(between(800, 2000)), price_per_kg: 3200, ...paidBy(buyers[2]), created_at: stamp(k, 16, 10) });
  }
  const notFuture = (x: Row) => new Date(x.created_at) <= new Date(now);
  await add('stock_adjustments', [
    { mill_id: mill.id, item: 'paddy', kg: 40000, note: lang === 'id' ? 'Stok awal' : 'Opening stock', created_at: stamp(days, 6, 0) },
    { mill_id: mill.id, item: 'rice', kg: 20000, note: lang === 'id' ? 'Stok awal' : 'Opening stock', created_at: stamp(days, 6, 0) },
  ]);
  await add('paddy_purchases', buys.filter(notFuture));
  await add('milling_runs', runs.filter(notFuture));
  const savedSales = await add('sales', sales.filter(notFuture));
  await add('gate_visits', [
    { mill_id: mill.id, plate: 'E 8812 KL', farmer_id: farmers[0].id, arrived_at: new Date(now - 38 * 60000).toISOString() },
    { mill_id: mill.id, plate: 'E 1934 PA', farmer_id: farmers[3].id, arrived_at: new Date(now - 12 * 60000).toISOString() },
  ]);
  // Running costs, two farmer advances and two buyer orders (one of them late).
  const exp: Row[] = [];
  // For 13 tonnes of rice a day: about Rp450 on each kilo.
  for (let k = days - 1; k >= 0; k -= 3) exp.push({ mill_id: mill.id, kind: 'diesel', amount_rp: Math.round(between(2600, 3600)) * 1000, spent_on: addDays(today, -k), how: 'cash' });
  for (let k = days - 1; k >= 0; k -= 7) exp.push({ mill_id: mill.id, kind: 'wages', amount_rp: 11500000, spent_on: addDays(today, -k), how: 'cash', note: lang === 'id' ? '9 orang' : '9 people' });
  for (let k = days - 1; k >= 0; k -= 28) exp.push({ mill_id: mill.id, kind: 'electricity', amount_rp: 24600000, spent_on: addDays(today, -k), how: 'transfer' });
  exp.push({ mill_id: mill.id, kind: 'repair', amount_rp: 3750000, spent_on: addDays(today, -9), how: 'cash', note: lang === 'id' ? 'Ganti rol karet' : 'New rubber rolls' });
  await add('expenses', exp);
  await add('advances', [
    { org_id: orgId, farmer_id: farmers[1].id, mill_id: mill.id, amount_rp: 3000000, given_on: addDays(today, -20) },
    { org_id: orgId, farmer_id: farmers[4].id, mill_id: mill.id, amount_rp: 1500000, given_on: addDays(today, -6) },
  ]);
  await add('orders', [
    { mill_id: mill.id, buyer_id: buyers[0].id, item: 'rice', kg: 8000, price_per_kg: rice, due_on: addDays(today, -1), created_at: stamp(9, 10, 0) },
    { mill_id: mill.id, buyer_id: buyers[1].id, item: 'rice', kg: 15000, price_per_kg: rice + 100, due_on: addDays(today, 6), created_at: stamp(2, 11, 0) },
  ]);
  // Things for the oversight screen: warning signs, a cash count that comes out short, a few changes.
  const f0 = farmers[2], f1 = farmers[5];
  const odd = [
    { mill_id: mill.id, farmer_id: f0.id, gross_kg: 4820, moisture_pct: 21.5, deduction_kg: 48, price_per_kg: paddy, created_at: stamp(1, 8, 40) },
    { mill_id: mill.id, farmer_id: f0.id, gross_kg: 4820, moisture_pct: 21.5, deduction_kg: 48, price_per_kg: paddy, created_at: stamp(1, 15, 5) },
    { mill_id: mill.id, farmer_id: f1.id, gross_kg: 3900, moisture_pct: 20.0, deduction_kg: 39, price_per_kg: Math.round(paddy * 1.18 / 25) * 25, created_at: stamp(2, 23, 12) },
  ];
  await add('paddy_purchases', odd);
  await add('milling_runs', [{ mill_id: mill.id, farmer_id: f1.id, paddy_kg: 7000, rice_kg: 3850, broken_kg: 350, bran_kg: 560, husk_kg: 1400, created_at: stamp(1, 18, 30) }]);
  await add('stock_adjustments', [{ mill_id: mill.id, item: 'rice', kg: -450, note: lang === 'id' ? 'Hitung ulang gudang' : 'Warehouse recount', created_at: stamp(3, 17, 0) }]);
  await add('cash_counts', { mill_id: mill.id, counted_rp: 18500000, note: lang === 'id' ? 'Saldo kas pagi' : 'Morning cash' });
  const s1 = { mill_id: mill.id, buyer_id: buyers[0].id, item: 'rice', kg: 400, price_per_kg: rice, ...paidBy(buyers[0]) };
  const p1 = { mill_id: mill.id, farmer_id: farmers[0].id, gross_kg: 900, moisture_pct: 19.5, deduction_kg: 9, price_per_kg: paddy, paid: true };
  await add('sales', [s1]);
  await add('paddy_purchases', [p1]);
  const should = 18500000 + Math.round(s1.kg * s1.price_per_kg) - Math.round((p1.gross_kg - p1.deduction_kg) * p1.price_per_kg);
  await add('cash_counts', { mill_id: mill.id, counted_rp: should - 350000, note: lang === 'id' ? 'Tutup kas sore' : 'Evening close' });
  // Two sales from before the last four days are deleted, for the list of changes.
  const before = stamp(4, 0, 0);
  const old = savedSales.filter((x) => Date.parse(x.created_at) < Date.parse(before)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 2);
  for (const x of old) await change('sales', x.id, { deleted_at: new Date().toISOString() });
  await change('organizations', orgId, { approve_over_rp: 40000000 });
  const ago = [27, 12, 40, 20];
  for (const [i, m] of machines.entries()) await change('machines', m.id, { last_service_on: new Date(now - ago[i % 4] * 86400000).toISOString().slice(0, 10) });
  const year = Number(today.slice(0, 4));
  await change('tax_settings', orgId, { entity: 'person', regime: 'final05', prior_year: year, prior_turnover_rp: 900000000, pph25_monthly: 0, pph21_monthly: 6200000, pph23_monthly: 1100000 });
  // Permits: two with no end date, one ending soon, two later.
  await add('permits', [
    { org_id: orgId, kind: 'nib', name: 'NIB (OSS)', number: '9120' + String(Math.floor(r() * 1e9)).padStart(9, '0') },
    { org_id: orgId, mill_id: mill.id, kind: 'env', name: 'SPPL', issued_on: addDays(today, -400) },
    { org_id: orgId, mill_id: mill.id, kind: 'scale', name: lang === 'id' ? 'Tera ulang timbangan' : 'Scale calibration', issued_on: addDays(today, -353), expires_on: addDays(today, 12) },
    { org_id: orgId, kind: 'land', name: lang === 'id' ? 'PBB tanah dan bangunan' : 'Land and building tax', expires_on: addDays(today, 70) },
    { org_id: orgId, kind: 'bpjs', name: 'BPJS Ketenagakerjaan', issued_on: addDays(today, -165), expires_on: addDays(today, 200) },
  ]);
  return orgId;
}
