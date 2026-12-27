// Files and receipts: the Excel download, the owner's backup, WhatsApp links, printing, and scale photos.
import { loadBackup } from './load';
import * as M from './model';
import { makeWorkbook, makeXlsx, type Cell } from './xlsx';
import { receiptText, waLink } from './receipt';
import { escposBytes, reportText } from './report';
import { printBytes } from './printer';
import { errMsg, toast } from './actions';
import { monthRows } from './months';
import { getApp, getBase, type App } from './store';
import type { Purchase, Sale } from './types';

export type ReceiptKind = 'buy' | 'sell';
/** A purchase or sale as far as a receipt needs it. */
export type ReceiptRecord = Partial<Purchase> & Partial<Sale> & { id: string; mill_id: string; created_at: string };

function receipt({ S, V, data, t, f }: App, kind: ReceiptKind, r: ReceiptRecord) {
  const who = kind === 'buy' ? data.farmers.find((x) => x.id === r.farmer_id) : data.buyers.find((x) => x.id === r.buyer_id);
  const text = receiptText(kind, r, {
    company: V.company, mill: V.snapOf(r.mill_id)?.name || '', who: who?.name || '', item: t('items')[r.item || 'rice'], lang: S.lang, payments: M.paymentsOf(data, r),
    advanceLeft: kind === 'buy' && Number(r.advance_rp) > 0 ? (V.advLeft.get(r.farmer_id!)?.left ?? null) : null,
    f: { rp: f.rp, kgs: f.kilos, pct: f.pct, date: f.dateOf, clock: M.clock },
  });
  return { text, phone: who?.phone };
}
/** The WhatsApp link of a receipt, to the farmer's or buyer's own number when it is known. */
export function receiptLink(app: App, kind: ReceiptKind, r: ReceiptRecord) {
  const { text, phone } = receipt(app, kind, r);
  return waLink(phone, text);
}
/** Prints a receipt on the Bluetooth printer: the same text as on WhatsApp. */
export async function printReceipt(kind: ReceiptKind, r: ReceiptRecord) {
  const t = getBase().t;
  try {
    await printBytes(escposBytes(receipt(getApp(), kind, r).text));
    toast(t('printed'));
  } catch (e: any) {
    if (e?.name !== 'NotFoundError') toast(e?.message === 'no-write' ? t('printNoWrite') : t('printFail'));
  }
}

let lastReport: { data: unknown; key: string; link: string } | null = null;
/** Today's totals as a WhatsApp message. Worked out once per copy of the data, language and minute. */
export function reportLink({ S, V, data, f }: App) {
  const key = [S.lang, V.money, Math.floor(Date.now() / 60000)].join('|');
  if (lastReport && lastReport.data === data && lastReport.key === key) return lastReport.link;
  const r = M.dayReport(data, V.millsWhere('report'), Date.now());
  const text = reportText(r, { company: V.company, lang: S.lang, money: V.money, f: { rp: f.rp, kgs: f.kilos, pct: f.pct, date: f.dateLong } });
  const link = waLink('', text);
  lastReport = { data, key, link };
  return link;
}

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

/** The records the history screen shows: what was picked there, or the nearest that is allowed. */
export function historyOf({ S, V, data, t }: App) {
  const kinds = ([['buys', V.canSee('buy') || V.money], ['runs', V.canSee('stock')], ['sales', V.money]] as const).filter(([, ok]) => ok).map(([k]) => k);
  const kind = kinds.includes(S.hist.kind) ? S.hist.kind : kinds[0] || 'buys';
  const mill = S.hist.mill !== 'all' && V.snapOf(S.hist.mill) ? S.hist.mill : 'all';
  // A month of longer ago comes from the server; the rest is on the phone.
  const { month } = S.hist, old = month ? monthRows(kind, month) : null;
  const { from, to } = month ? M.monthDays(month) : M.periodDays(S.hist.period, V.now);
  const rows = month && !Array.isArray(old) ? [] : M.searchRows(M.historyRows(month ? { ...data, [kind]: old } : data, kind, mill === 'all' ? V.millIds : [mill], from, to), S.hist.find, t('items'));
  return { kinds, kind, mill, from, to, rows, total: M.historyTotals(rows, kind) };
}
/** Downloads what the history screen shows as an Excel file. */
export function downloadHistory() {
  const app = getApp(), { t } = app, h = historyOf(app);
  const one = (v: unknown): Cell => (v == null ? null : Math.round(Number(v) * 10) / 10);
  const head = { buys: t('xBuys'), runs: t('xRuns'), sales: t('xSales') }[h.kind];
  const rows = h.rows.map((r): Cell[] => {
    const first: Cell[] = [r.day, M.clock(r.created_at), r.mill, r.who];
    const no = String(r.id).replace(/-/g, '').slice(0, 8).toUpperCase(), paid = r.paid ? t('paidL') : t('unpaidL');
    const payments = M.paymentsOf(app.data, r), got = payments.reduce((sum, p) => sum + p.amount, 0), how = [...new Set(payments.map((p) => t('hows')[p.how]))].join(' + ');
    if (h.kind === 'buys') return [...first, one(r.gross_kg), one(r.deduction_kg), one(r.net_kg), one(r.moisture_pct), Number(r.price_per_kg), r.total, paid, how, got, no];
    if (h.kind === 'runs') return [...first, one(r.paddy_kg), one(r.rice_kg), one(r.yield), one(r.broken_kg), one(r.bran_kg), one(r.husk_kg), one(r.head_rice_pct), no];
    return [...first, t('items')[r.item || 'rice'], one(r.kg), Number(r.price_per_kg), r.total, paid, how, got, no];
  });
  const name = t('histKinds')[h.kind];
  saveFile(makeXlsx(`${name} ${h.from} ${h.to}`, head, rows), `giling-${name.toLowerCase()}-${h.from}-${h.to}.xlsx`);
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

/** A picture on the page as text, the way the outbox keeps it. */
export async function asDataUrl(url: string): Promise<string> {
  const photo = await (await fetch(url)).blob();
  return new Promise((done, failed) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = failed; r.readAsDataURL(photo); });
}
/** A photo from the camera, made small enough to send on a weak signal (under 350 KB). */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    let side = 1280, q = 0.72, out = '';
    for (let tries = 0; tries < 6; tries++) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q);
      if (out.length * 0.75 < 350000) return out;
      side = Math.round(side * 0.8); q = Math.max(0.45, q - 0.08);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
