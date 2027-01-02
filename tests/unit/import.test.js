// Old records from an Excel file: what is read, what is refused, and files that were made to do harm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import '../../scripts/ts-hooks.js';

const { readXlsx } = await import('../../src/lib/xlsx-read.ts'), { checkImport, dateOf, numberOf } = await import('../../src/lib/import.ts'), { T, loadWords } = await import('../../src/lib/i18n.ts');

const LETTERS = 'ABCDEFGHIJ', esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cell = (v, r, i) => (v == null ? '' : typeof v === 'number' ? `<c r="${LETTERS[i]}${r}"><v>${v}</v></c>` : `<c r="${LETTERS[i]}${r}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`);
const sheetXml = (rows) => `<?xml version="1.0"?><worksheet><sheetData>${rows.map((row, y) => `<row r="${y + 1}">${row.map((v, i) => cell(v, y + 1, i)).join('')}</row>`).join('')}</sheetData></worksheet>`;
/** A real .xlsx with these sheets: { Petani: [[...], ...] }. `more` adds or replaces parts of the file. */
const workbook = (sheets, more = {}) => zipSync(Object.fromEntries(Object.entries({
  'xl/workbook.xml': `<workbook><sheets>${Object.keys(sheets).map((name, i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships>${Object.keys(sheets).map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
  ...Object.fromEntries(Object.values(sheets).map((rows, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(rows)])), ...more,
}).map(([name, text]) => [name, typeof text === 'string' ? strToU8(text) : text])));

await loadWords('en');
const t = (key) => T.en[key], nothing = { paddy: 0, rice: 0, broken: 0, bran: 0, husk: 0 };
const check = (sheets, { farmers = [], buyers = [], stock = {} } = {}) => checkImport(readXlsx(workbook(sheets)), { data: { farmers, buyers }, mill: 'm1', stock: { ...nothing, ...stock }, today: '2027-01-03', t });
const why = (bytes) => { try { readXlsx(bytes); return null; } catch (e) { return e.why ?? `other: ${e.message}`; } };

test('farmers, buyers, debts and stock come out of one file, in the way people type them', () => {
  const { rows, fresh, known, problems } = check({
    Petani: [['Nama', 'Desa', 'No HP'], ['Contoh: Pak Budi', 'Desa contoh', '0812'], ['Pak Asep', 'Ciranjang', '081200000001'], [' bu tini ', null, null], [null, null, null]],
    'PEMBELI': [['Nama pembeli', 'Batas utang (Rp)', 'Tempo'], ['Agen Maju', 'Rp 50.000.000', 14]],
    Utang: [['Jenis', 'Nama', 'Jumlah', 'Sejak'], ['Pembeli', 'Agen Maju', '12.500.000', '31/12/2026'], ['Kasbon', 'Bu Tini', 250000, null], ['Pabrik berutang ke petani', 'Pak Oman', '1,750,000', 46022]],
    Stok: [['Barang', 'Berat (kg)'], ['Gabah', '22.500'], ['Beras', 8000], ['Dedak', 120]],
  }, { farmers: [{ id: 'f1', mill_id: 'm1', name: 'Bu Tini' }, { id: 'f2', mill_id: 'm2', name: 'Pak Asep' }], stock: { rice: 7000, bran: 120 } });
  assert.deepEqual(problems, []);
  assert.deepEqual(rows.farmers.map((f) => [f.name, f.village, f.phone]), [['Pak Asep', 'Ciranjang', '081200000001'], ['Pak Oman', undefined, undefined]], 'somebody at another mill is somebody else');
  assert.deepEqual(rows.buyers.map((b) => [b.name, b.limit_rp, b.pay_days]), [['Agen Maju', 50000000, 14]]);
  assert.deepEqual(rows.debts.map((d) => [d.buyer_id === rows.buyers[0].id, d.farmer_id === rows.farmers[1].id, d.amount_rp, d.since_on]), [[true, false, 12500000, '2026-12-31'], [false, true, 1750000, '2025-12-31']]);
  assert.deepEqual(rows.advances.map((a) => [a.farmer_id, a.amount_rp]), [['f1', 250000]]);
  assert.deepEqual(rows.stock.map((s) => [s.item, s.kg]), [['paddy', 22500], ['rice', 1000]], 'the difference with what is there; the same is nothing');
  assert.deepEqual([fresh, known], [{ farmers: 2, buyers: 1, debts: 3, stock: 2 }, { farmers: 1, buyers: 0, debts: 0, stock: 1 }]);
});

test('numbers and days in every way people type them', () => {
  for (const [v, n] of [['1.250.000', 1250000], ['1,250,000', 1250000], ['Rp 75.000', 75000], ['22,5', 22.5], ['22.5', 22.5], ['1.250,5', 1250.5], [12, 12], ['-3', -3], ['', null], ['dua', null], ['1e5', null], ['0x10', null], ['=1+1', null]]) assert.equal(numberOf(v), n, String(v));
  for (const [v, d] of [[46022, '2025-12-31'], ['2026-12-31', '2026-12-31'], ['31/12/2026', '2026-12-31'], ['1-2-2026', '2026-02-01'], ['31/2/2026', null], ['yesterday', null], [5, null]]) assert.equal(dateOf(v), d, String(v));
});

test('a row that is wrong is named with its number, and the good ones still come in', () => {
  const { rows, problems } = check({
    Petani: [['Nama', 'HP'], ['Pak Asep', '1'], ['pak asep', '2'], [null, '3'], ['x'.repeat(81), null], ['Pak \u202Egnp.exe', null]],
    Utang: [['Siapa', 'Nama', 'Jumlah', 'Sejak'], ['Tetangga', 'A', 5, null], ['Pembeli', 'A', -5, null], ['Pembeli', 'A', 'banyak', null], ['Pembeli', 'A', 5, '2030-01-01'], ['Pembeli', 'A', 0, null]],
    Stok: [['Barang', 'Jumlah karung'], ['Beras', 5]],
  });
  assert.deepEqual(rows.farmers.map((f) => f.name), ['Pak Asep']);
  assert.deepEqual(problems.map((p) => [p.part, p.row]), [['farmers', 3], ['farmers', 4], ['farmers', 5], ['farmers', 6], ['debts', 2], ['debts', 3], ['debts', 4], ['debts', 5], ['debts', 6], ['stock', 0]]);
  assert.equal(rows.debts.length + rows.buyers.length, 0);
});

test('a file that is no Excel file, is too big, or holds macros is refused', () => {
  const ok = { Petani: [['Nama'], ['Pak Asep']] };
  assert.equal(why(strToU8('Nama;Desa\nPak Asep;X')), 'notExcel');
  assert.equal(why(new Uint8Array(0)), 'notExcel');
  assert.equal(why(zipSync({ 'readme.txt': strToU8('hi') })), 'notExcel');
  assert.equal(why(workbook(ok).slice(0, 200)), 'notExcel');
  assert.equal(why(new Uint8Array(3_000_001)), 'tooBig');
  assert.equal(why(workbook(ok, { 'xl/vbaProject.bin': 'macro' })), 'formula');
  assert.equal(why(workbook(ok, { 'xl/worksheets/sheet1.xml': `<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]>${sheetXml([['Nama'], ['&b;']])}` })), 'formula');
  // A few kilobytes that open into hundreds of megabytes.
  const bomb = workbook(ok, { 'xl/sharedStrings.xml': new Uint8Array(60_000_000).fill(65) });
  assert.ok(bomb.length < 100_000);
  const from = performance.now();
  assert.equal(why(bomb), 'tooBig');
  assert.ok(performance.now() - from < 500, 'it is refused before it is opened');
  // The same with a file that says it is small: no more comes out than it says.
  const liar = workbook(ok, { 'xl/sharedStrings.xml': new Uint8Array(20_000_000).fill(65) }), sizeAt = Buffer.from(liar).lastIndexOf('xl/sharedStrings.xml') - 46 + 24;
  new DataView(liar.buffer, liar.byteOffset).setUint32(sizeAt, 10, true);
  const lied = performance.now();
  assert.ok([null, 'notExcel'].includes(why(liar)));
  assert.ok(performance.now() - lied < 1000);
  assert.equal(why(workbook({ Petani: Array.from({ length: 5000 }, () => ['x']) })), 'tooBig');
});

test('what a planted file holds stays text: no formula, no link to another file, no prototype, no endless pattern', () => {
  const plain = (rows, more) => readXlsx(workbook({ Petani: rows }, more))[0];
  // A formula keeps only the value that Excel saved, as a piece of text.
  const formula = plain([['Nama']], { 'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1"><c r="A1" t="str"><f>HYPERLINK("http://evil.example","x")</f><v>=cmd|' /C calc'!A0</v></c></row></sheetData></worksheet>` });
  assert.deepEqual(formula.rows, [["=cmd|' /C calc'!A0"]]);
  assert.deepEqual(readXlsx(workbook({ Petani: [['Nama']] }, { 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="../../../etc/passwd" TargetMode="External"/></Relationships>' })), []);
  const odd = check({ Petani: [['Nama', '__proto__', 'constructor'], ['__proto__', 'x', 'y'], ['<img src=x onerror=alert(1)>', 'x', 'y']] });
  assert.deepEqual(odd.rows.farmers.map((f) => f.name), ['__proto__', '<img src=x onerror=alert(1)>'], 'a name is only text: React shows it as it is');
  assert.equal({}.polluted, undefined);
  assert.equal(plain([['Nama']], { 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="ZZZ1"><v>1</v></c><c r="A1"><v>2</v></c></row></sheetData></worksheet>' }).rows[0].length, 1, 'a cell far to the right is left out');
  for (const evil of ['<c '.repeat(300_000), `<c r="A1" t="inlineStr"><is>${'<t '.repeat(200_000)}`, `<c r="${'A'.repeat(500_000)}1"><v>1</v></c>`, `<c r="A1"><v${' '.repeat(500_000)}`, `&#${'9'.repeat(400_000)};`]) {
    const from = performance.now();
    try { plain([['Nama']], { 'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1">${evil}</row></sheetData></worksheet>` }); } catch (e) { assert.ok(e.why, e.message); }
    assert.ok(performance.now() - from < 1500, `${evil.slice(0, 20)} took ${Math.round(performance.now() - from)} ms`);
  }
});
