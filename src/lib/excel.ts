// The Excel files: the history, the books of a year, and the owner's backup. Only loaded when somebody downloads one.
import { errMsg, toast } from './actions';
import { historyOf } from './files';
import { loadBackup } from './load';
import * as M from './model';
import { getApp } from './store';
import { makeWorkbook, makeXlsx, type Cell } from './xlsx';

function saveFile(bytes: Uint8Array, filename: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Downloads what the history screen shows as an Excel file. */
export function downloadHistory() {
  const app = getApp(), { t } = app, h = historyOf(app);
  const one = (v: unknown): Cell => (v == null ? null : Math.round(Number(v) * 10) / 10);
  const head = { buys: t('xBuys'), runs: t('xRuns'), sales: t('xSales') }[h.kind];
  const rows = h.rows.map((r): Cell[] => {
    const first: Cell[] = [r.day, M.clock(r.created_at), r.mill, r.who];
    const no = String(r.id).replace(/-/g, '').slice(0, 8).toUpperCase(), paid = r.paid ? `${t('paidL')}, ${t('hows')[r.paid_how || 'cash'].toLowerCase()}` : t('unpaidL');
    if (h.kind === 'buys') return [...first, one(r.gross_kg), one(r.deduction_kg), one(r.net_kg), one(r.moisture_pct), Number(r.price_per_kg), r.total, paid, no];
    if (h.kind === 'runs') return [...first, one(r.paddy_kg), one(r.rice_kg), one(r.yield), one(r.broken_kg), one(r.bran_kg), one(r.husk_kg), one(r.head_rice_pct), no];
    return [...first, t('items')[r.item || 'rice'], one(r.kg), Number(r.price_per_kg), r.total, paid, no];
  });
  const name = { buys: t('hBuys'), runs: t('hRuns'), sales: t('hSales') }[h.kind];
  saveFile(makeXlsx(`${name} ${h.from} ${h.to}`, head, rows), `giling-${name.toLowerCase()}-${h.from}-${h.to}.xlsx`);
}
/** The accounting page as an Excel file: a sheet for the profit and one for the money, with a column for each month. */
export function downloadBooks({ months, year: total }: { months: M.BookMonth[]; year: M.BookMonth }, year: number, name: string) {
  const { t, f } = getApp(), columns = [...months, total], names = t('moneyNames'), kinds = t('expKinds');
  const line = (title: string, of: (b: M.BookMonth) => number | null): Cell[] => [title, ...columns.map((b) => { const v = of(b); return v == null ? null : Math.round(v); })];
  const header = [`${name} ${year}`, ...months.map((b) => f.monthName(b.month, year)), t('total')];
  saveFile(makeWorkbook([
    { name: t('bookProfit'), header, rows: [
      line(t('bookRice'), (b) => b.rice), line(t('bookOther'), (b) => b.other), line(t('bookToll'), (b) => b.toll), line(t('bookIncome'), (b) => b.income), line(t('bookPaddy'), (b) => b.paddy),
      ...M.EXPENSE_KINDS.map((k) => line(kinds[k], (b) => b.costs[k] ?? 0)), line(t('bookNet'), (b) => b.profit),
    ] },
    { name: t('bookMoney'), header, rows: [...[...M.MONEY_IN, ...M.MONEY_OUT].map((k) => line(names[k], (b) => b.money[k])), line(t('bookLeft'), (b) => b.moneyIn - b.moneyOut)] },
  ]), `giling-${t('pages').books[0].toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${year}.xlsx`);
}
/** The owner's backup: every record of the company, hidden ones too, one sheet per table. */
export async function downloadBackup() {
  const { S, t } = getApp();
  try {
    const all: Record<string, any[]> = await loadBackup(S.orgId!);
    const cell = (v: unknown): Cell => (v == null ? null : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'object' ? JSON.stringify(v) : String(v));
    const org = all.organizations[0];
    const now = new Date();
    const sheets: { name: string; header: string[]; rows: Cell[][] }[] = [{
      name: 'Info', header: [t('backupWhat'), t('backupVal')],
      rows: [[t('company'), org?.name || ''], [t('backupAt'), `${M.dayKey(now)} ${M.clock(now)} WIB`], ...Object.entries(all).map(([k, rows]) => [k, rows.length])],
    }];
    for (const [k, rows] of Object.entries(all)) {
      const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      sheets.push({ name: k, header: cols.length ? cols : ['id'], rows: rows.map((r) => cols.map((c) => cell(r[c]))) });
    }
    const slug = String(org?.name || 'perusahaan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'perusahaan';
    saveFile(makeWorkbook(sheets), `giling-cadangan-${slug}-${M.dayKey(now)}.xlsx`);
    toast(t('backupDone'));
  } catch (e) { toast(errMsg(e)); }
}
/** The report for a bank as an Excel file: the months, and where everything stands today. */
export function downloadBank({ months, sum, madeKg }: M.BankYear, x: M.BankPosition, name: string) {
  const { t, f } = getApp(), whole = (v: number | null) => (v == null ? null : Math.round(v)), day = M.dayKey(Date.now());
  const line = (title: string, kg: number, b: M.BookMonth): Cell[] => [title, whole(kg), whole(b.income), whole(b.paddy == null ? null : b.paddy + b.spent), whole(b.profit), whole(b.moneyIn), whole(b.moneyOut)];
  saveFile(makeWorkbook([
    { name: t('bankYear'), header: [name, `${t('items').rice} (kg)`, t('bookIncome'), t('bookCosts'), t('bookNet'), t('bookIn'), t('bookOut')], rows: [...months.map((m) => line(`${f.monthName(m.month, m.year)} ${m.year}`, m.madeKg, m)), line(t('total'), madeKg, sum)] },
    { name: t('bankPos'), header: [f.dateYear(day), 'Rp'], rows: [[t('bankStock'), whole(x.stock)], [t('bankOwed'), whole(x.owed)], [t('bankAdv'), whole(x.advances)], [t('bankCash'), whole(x.cash)], [t('bankDebt'), -whole(x.debt)!], [t('bankNet'), whole(x.net)], [t('bankHow')]] },
  ]), `giling-bank-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${day}.xlsx`);
}
/** The file to fill in with old records. Its example rows are left out when the file comes back (EXAMPLE in import.ts). */
export function downloadImportSample() {
  const { t, V, isId } = getApp(), columns = t('impColumns'), parts = t('impParts'), who = t('impWho'), items = t('items'), x = isId ? 'Contoh' : 'Example', ago = (days: number) => M.addDays(V.day, -days);
  const sheet = (part: keyof typeof parts, rows: Cell[][]) => ({ name: parts[part], header: Object.values(columns[part]), rows });
  saveFile(makeWorkbook([
    sheet('farmers', [[`${x} Pak Wahyu`, 'Sukamaju', '0812 0000 0001'], [`${x} Bu Ningsih`, 'Karangsari', null]]),
    sheet('buyers', [[`${x} Toko Makmur`, '0812 0000 0002', 25_000_000, 14]]),
    sheet('debts', [[who.buyer, `${x} Toko Makmur`, 7_500_000, ago(20), null], [who.farmer, `${x} Pak Wahyu`, 1_000_000, ago(35), null], [who.owed, `${x} Bu Ningsih`, 2_250_000, ago(4), null]]),
    sheet('stock', [[items.paddy, null], [items.rice, null], [items.broken, null], [items.bran, null], [items.husk, null]]),
  ]), isId ? 'giling-catatan-lama.xlsx' : 'giling-old-records.xlsx');
}
