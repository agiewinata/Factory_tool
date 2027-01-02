// Tests for money owed, history, receipts, the Excel file and the staff guide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as M from '../../src/lib/model.ts';
import { makeXlsx, makeWorkbook } from '../../src/lib/xlsx.ts';
import { receiptText, waNumber, waLink } from '../../src/lib/receipt.ts';

const NOW = Date.parse('2026-12-23T07:00:00Z');
const at = (day, hhmm = '09:00') => new Date(`${day}T${hhmm}:00+07:00`).toISOString();

test('money owed: unpaid purchases and sales of any age, oldest first, with pending ones', () => {
  const data = {
    owedBuys: [
      { id: 'a', mill_id: 'm1', paid: false, net_kg: 1000, price_per_kg: 7000, total_rp: 7000000, created_at: at('2026-06-01') },
      { id: 'b', mill_id: 'm1', paid: false, net_kg: 500, price_per_kg: 7500, total_rp: 3750000, created_at: at('2026-12-22') },
      { id: 'c', mill_id: 'm2', paid: false, net_kg: 1, price_per_kg: 1, total_rp: 1, created_at: at('2026-12-22') },
    ],
    buys: [{ id: 'p', mill_id: 'm1', net_kg: 100, price_per_kg: 7600, created_at: at('2026-12-23'), _pending: true }, { id: 'b', mill_id: 'm1', paid: false, net_kg: 500, price_per_kg: 7500, total_rp: 3750000, created_at: at('2026-12-22') }],
    owedSales: [{ id: 's', mill_id: 'm1', paid: false, kg: 1000, price_per_kg: 12900, total_rp: 12900000, created_at: at('2026-12-01') }],
    sales: [],
  };
  const o = M.owed(data, ['m1'], NOW);
  assert.deepEqual(o.farmers.rows.map((r) => r.id), ['a', 'b', 'p']);
  assert.equal(o.farmers.total, 7000000 + 3750000 + 760000);
  assert.equal(o.farmers.rows[0].days, 205);
  assert.equal(o.buyers.total, 12900000);
});

test('periods for the history', () => {
  assert.deepEqual(M.periodDays('week', NOW), { from: '2026-12-17', to: '2026-12-23' });
  assert.deepEqual(M.periodDays('month', NOW), { from: '2026-12-01', to: '2026-12-23' });
  assert.deepEqual(M.periodDays('lastMonth', NOW), { from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual(M.periodDays('lastMonth', Date.parse('2027-01-05T03:00:00Z')), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(M.periodDays('lastMonth', Date.parse('2027-03-10T03:00:00Z')), { from: '2027-02-01', to: '2027-02-28' });
  assert.equal(M.periodDays('90', NOW).from, '2026-09-25');
});

test('history rows and totals', () => {
  const data = {
    mills: [{ id: 'm1', name: 'Indramayu' }],
    farmers: [{ id: 'f1', name: 'Pak Darto' }],
    buyers: [],
    buys: [
      { id: 'x', mill_id: 'm1', farmer_id: 'f1', net_kg: 1000, price_per_kg: 7000, total_rp: 7000000, created_at: at('2026-12-20') },
      { id: 'y', mill_id: 'm1', farmer_id: 'f1', net_kg: 500, price_per_kg: 8000, created_at: at('2026-12-22'), _pending: true },
      { id: 'z', mill_id: 'm1', farmer_id: 'f1', net_kg: 500, price_per_kg: 8000, created_at: at('2026-11-22') },
    ],
    runs: [{ id: 'r', mill_id: 'm1', paddy_kg: 1000, rice_kg: 620, created_at: at('2026-12-21') }],
  };
  const rows = M.historyRows(data, 'buys', ['m1'], '2026-12-17', '2026-12-23');
  assert.deepEqual(rows.map((r) => r.id), ['y', 'x']);
  assert.equal(rows[1].who, 'Pak Darto');
  assert.equal(rows[0].total, 4000000);
  assert.deepEqual(M.historyTotals(rows, 'buys'), { count: 2, kg: 1500, rp: 11000000, yield: null });
  const runs = M.historyRows(data, 'runs', ['m1'], '2026-12-01', '2026-12-23');
  assert.equal(M.historyTotals(runs, 'runs').yield, 62);
});

test('a purchase receipt', () => {
  const f = { rp: (v) => 'Rp' + Math.round(v).toLocaleString('id-ID'), kgs: (v) => v.toLocaleString('id-ID') + ' kg', pct: (v) => v.toLocaleString('id-ID') + '%', date: () => '24 Des 2026', clock: () => '08.12' };
  const t = receiptText('buy', { id: 'abcd1234-0000', gross_kg: 5000, deduction_kg: 50, moisture_pct: 22.4, price_per_kg: 7600, created_at: '2026-12-24T01:12:00Z', paid: false },
    { company: 'PB Tes', mill: 'Haurgeulis', who: 'Pak Budi', lang: 'id', f });
  assert.match(t, /Berat bersih: 4\.950 kg/);
  assert.match(t, /Total: Rp37\.620\.000/);
  assert.match(t, /Belum dibayar/);
  assert.match(t, /No: ABCD1234/);
});

test('WhatsApp numbers and links', () => {
  assert.equal(waNumber('0812-3456-7890'), '6281234567890');
  assert.equal(waNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(waNumber('812345678'), '62812345678');
  assert.equal(waNumber(''), '');
  assert.equal(waNumber('123'), '');
  assert.equal(waLink('', 'a b'), 'https://wa.me/?text=a%20b');
  assert.equal(waLink('0812345678', 'x&y'), 'https://wa.me/62812345678?text=x%26y');
  assert.equal(waLink('', 'a\ud800b'), 'https://wa.me/?text=a%EF%BF%BDb', 'a broken character does not stop the screen');
});

test('the Excel file opens with the right cells', () => {
  const bytes = makeXlsx('Pembelian Des/2026', ['Tanggal', 'Petani', 'Berat (kg)', 'Total (Rp)'], [
    ['2026-12-24 08.12', 'Pak "Budi" & <Sri>', 4950, 37620000],
    ['2026-12-24 09.00', 'Bu Ani', 2000.5, null],
  ]);
  const dir = mkdtempSync(join(tmpdir(), 'xlsx-'));
  const file = join(dir, 'a.xlsx');
  writeFileSync(file, bytes);
  let out;
  try {
    out = execFileSync('python3', ['-c', `import openpyxl,json,sys;ws=openpyxl.load_workbook(sys.argv[1]).active;print(json.dumps([ws.title]+[[c.value for c in r] for r in ws.iter_rows()]))`, file]).toString();
  } catch (e) {
    if (/No module named/.test(String(e.stderr))) return; // openpyxl not installed: skip the read-back
    throw e;
  }
  const [title, ...rows] = JSON.parse(out);
  assert.equal(title, 'Pembelian Des 2026');
  assert.deepEqual(rows[0], ['Tanggal', 'Petani', 'Berat (kg)', 'Total (Rp)']);
  assert.deepEqual(rows[1], ['2026-12-24 08.12', 'Pak "Budi" & <Sri>', 4950, 37620000]);
  assert.deepEqual(rows[2], ['2026-12-24 09.00', 'Bu Ani', 2000.5, null]);
});

test('a backup file with several sheets opens in Excel with every sheet and value', () => {
  const bytes = makeWorkbook([
    { name: 'Info', header: ['Kunci', 'Isi'], rows: [['Perusahaan', 'PB <Tes>'], ['Dibuat', '2026-12-24']] },
    { name: 'paddy_purchases', header: ['id', 'gross_kg', 'paid'], rows: [['a1', 4950.5, 'TRUE'], ['a2', 1000, 'FALSE']] },
    { name: 'paddy_purchases', header: ['id'], rows: [] }, // same name twice must not break the file
  ]);
  const file = join(tmpdir(), `giling-backup-${process.pid}.xlsx`);
  writeFileSync(file, bytes);
  let out;
  try {
    out = execFileSync('python3', ['-c', 'import openpyxl,json,sys;wb=openpyxl.load_workbook(sys.argv[1]);print(json.dumps({ws.title:[[c.value for c in r] for r in ws.iter_rows()] for ws in wb.worksheets}))', file]).toString();
  } catch (e) {
    if (/No module named/.test(String(e.stderr))) return;
    throw e;
  }
  const wb = JSON.parse(out);
  assert.deepEqual(Object.keys(wb), ['Info', 'paddy_purchases', 'paddy_purchases 3']);
  assert.deepEqual(wb.Info[1], ['Perusahaan', 'PB <Tes>']);
  assert.deepEqual(wb.paddy_purchases[1], ['a1', 4950.5, 'TRUE']);
  assert.deepEqual(wb['paddy_purchases 3'], [['id']]);
});

test('the parts of the staff guide count up, each number once', () => {
  const guide = readFileSync(new URL('../../public/panduan.html', import.meta.url), 'utf8');
  const numbers = [...guide.matchAll(/<h2>(\d+)\./g)].map(([, number]) => Number(number));
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
});
