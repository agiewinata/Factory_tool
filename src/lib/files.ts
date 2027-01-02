// Files and receipts: WhatsApp links, printing, what the history shows, and photos. The Excel files are made in excel.ts.
import * as M from './model';
import { receiptText, waLink } from './receipt';
import { escposBytes, reportText } from './report';
import { printBytes } from './printer';
import { errMsg, toast } from './actions';
import { yearKey } from './older';
import { getApp, getBase, type App, type Older, type OlderRow } from './store';
import type { OrgData, Purchase, Sale } from './types';
import type { View } from './view';

export type ReceiptKind = 'buy' | 'sell';
/** A purchase or sale as far as a receipt needs it. */
export type ReceiptRecord = Partial<Purchase> & Partial<Sale> & { id: string; mill_id: string; created_at: string };

function receipt({ S, V, data, company, t, f }: App, kind: ReceiptKind, r: ReceiptRecord) {
  const who = kind === 'buy' ? data.farmers.find((x) => x.id === r.farmer_id) : data.buyers.find((x) => x.id === r.buyer_id);
  const text = receiptText(kind, r, {
    company, mill: V.mill.name, who: who?.name || '', item: t('items')[r.item || 'rice'], lang: S.lang,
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
export const printReceipt = (kind: ReceiptKind, r: ReceiptRecord) => printText(() => receipt(getApp(), kind, r).text);
export async function printText(text: () => string) {
  const t = getBase().t;
  try {
    await printBytes(escposBytes(text()));
    toast(t('printed'));
  } catch (e: any) {
    if (e?.name !== 'NotFoundError') toast(e?.message === 'no-write' ? t('printNoWrite') : t('printFail'));
  }
}

let lastReport: { data: unknown; key: string; link: string } | null = null;
/** Today's totals as a WhatsApp message. Worked out once per copy of the data, language and minute. */
export function reportLink({ S, V, data, company, f }: App) {
  const key = [S.lang, V.money, Math.floor(Date.now() / 60000)].join('|');
  if (lastReport && lastReport.data === data && lastReport.key === key) return lastReport.link;
  const r = M.dayReport(data, [V.mill], Date.now());
  const text = reportText(r, { company, lang: S.lang, money: V.money, f: { rp: f.rp, kgs: f.kilos, pct: f.pct, date: f.dateLong } });
  const link = waLink('', text);
  lastReport = { data, key, link };
  return link;
}

/** The records the history screen shows: what was picked there, or the nearest that is allowed. */
export function historyOf({ S, V, data }: App) {
  const kinds = ([['buys', V.canSee('buysSee')], ['runs', V.canSee('stock')], ['sales', V.money]] as const).filter(([, ok]) => ok).map(([k]) => k);
  const kind = kinds.includes(S.hist.kind) ? S.hist.kind : kinds[0] || 'buys';
  const { from, to } = M.periodDays(S.hist.period, V.now, yearOf(S.hist.year, V));
  const rows = M.historyRows(S.hist.period === 'year' ? ofYear(data, kind, S.years[yearKey(V.mill.id, kind, yearOf(S.hist.year, V))]) : data, kind, [V.mill.id], from, to);
  return { kinds, kind, from, to, rows, total: M.historyTotals(rows, kind) };
}
/** The year that was picked; this year until someone picks one. */
export const yearOf = (picked: number, V: View) => picked || Number(V.day.slice(0, 4));
/** The records of a whole year in place of the last 90 days, with what still waits on this phone. */
function ofYear(data: OrgData, kind: M.HistoryKind, year: Older<OlderRow[]> | undefined): OrgData {
  const waiting = (data[kind] as OlderRow[]).filter((r) => r._pending);
  return { ...data, [kind]: [...waiting, ...(year?.got ?? [])] };
}
/** The Excel downloads, loaded when somebody asks for one: excel((x) => x.downloadHistory()). */
export const excel = (run: (x: typeof import('./excel')) => unknown) => import('./excel').then(run).catch((e) => toast(errMsg(e)));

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
