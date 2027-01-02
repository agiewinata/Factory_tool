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
