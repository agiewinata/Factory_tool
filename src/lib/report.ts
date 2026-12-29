// The daily report text (for WhatsApp) and the printer bytes for a receipt.
import type { DayReport } from './model';
import type { Lang } from './types';

export interface ReportContext {
  company: string; lang: Lang; money: boolean;
  f: { rp(v: number): string; kgs(v: number): string; pct(v: number): string; date(day: string): string };
}

/** r: from model.dayReport. ctx: { company, lang, money (may see money), f: { rp, kgs, pct, date } }. */
export function reportText(r: DayReport, ctx: ReportContext): string {
  const id = ctx.lang === 'id';
  const { rp, kgs, pct, date } = ctx.f;
  const L: string[] = [];
  L.push(`*${id ? 'Laporan harian' : 'Daily report'} ${ctx.company}*`);
  L.push(date(r.day));
  for (const m of r.per) {
    L.push('');
    L.push(`*${m.name}*`);
    L.push(`${id ? 'Gabah masuk' : 'Paddy in'}: ${kgs(m.paddyKg)}${ctx.money && m.paddyRp ? ` (${rp(m.paddyRp)})` : ''}`);
    L.push(`${id ? 'Gabah digiling' : 'Paddy milled'}: ${kgs(m.milledKg)}`);
    L.push(`${id ? 'Beras keluar' : 'Rice out'}: ${kgs(m.riceKg)}${m.yield != null ? `, ${id ? 'rendemen' : 'yield'} ${pct(m.yield)}` : ''}`);
    if (ctx.money) {
      L.push(`${id ? 'Penjualan' : 'Sales'}: ${rp(m.saleRp)}`);
      if (m.costRp) L.push(`${id ? 'Pengeluaran' : 'Expenses'}: ${rp(m.costRp)}`);
      L.push(`${id ? 'Perkiraan untung' : 'Estimated profit'}: ${m.profit == null ? (id ? 'belum bisa dihitung' : 'not enough data') : rp(Math.round(m.profit))}`);
    }
    L.push(`${id ? 'Stok' : 'Stock'}: ${id ? 'gabah' : 'paddy'} ${kgs(m.stock.paddy)}, ${id ? 'beras' : 'rice'} ${kgs(m.stock.rice)}`);
  }
  if (r.per.length > 1) {
    L.push('');
    L.push(`*${id ? 'Semua pabrik' : 'All mills'}*`);
    L.push(`${id ? 'Gabah masuk' : 'Paddy in'}: ${kgs(r.total.paddyKg)} · ${id ? 'Beras keluar' : 'Rice out'}: ${kgs(r.total.riceKg)}`);
    if (ctx.money) L.push(`${id ? 'Perkiraan untung' : 'Estimated profit'}: ${r.total.profit == null ? '–' : rp(Math.round(r.total.profit))}`);
  }
  if (ctx.money) {
    L.push('');
    L.push(`${id ? 'Belum dibayar ke petani' : 'Still to pay farmers'}: ${rp(r.owedFarmers)}`);
    L.push(`${id ? 'Belum dibayar pembeli' : 'Buyers still owe'}: ${rp(r.owedBuyers)}`);
    if (r.advancesLeft) L.push(`${id ? 'Sisa kasbon petani' : 'Farmer advances left'}: ${rp(r.advancesLeft)}`);
    if (r.ordersOpen) L.push(`${id ? 'Pesanan belum selesai' : 'Open orders'}: ${r.ordersOpen}`);
  }
  return L.join('\n');
}

/**
 * ESC/POS bytes for a small receipt printer (58 mm, 32 letters a line), from the same text as the
 * WhatsApp receipt. *Bold* lines print bold. Letters the printer cannot show become plain ones.
 */
export function escposBytes(text: string, width = 32): Uint8Array<ArrayBuffer> {
  const out = [0x1b, 0x40, 0x1b, 0x74, 0x00]; // reset, plain character table
  const plain = (s: string): string => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u00a0\u202f\u2007]/g, ' ').replace(/\u2212/g, '-').replace(/[·•]/g, '-').replace(/[–—]/g, '-').replace(/×/g, 'x')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e]/g, '?');
  const wrap = (s: string): string[] => {
    const lines: string[] = [];
    let cur = '';
    for (const word of s.split(' ')) {
      if (!cur) cur = word;
      else if ((cur + ' ' + word).length <= width) cur += ' ' + word;
      else { lines.push(cur); cur = word; }
      while (cur.length > width) { lines.push(cur.slice(0, width)); cur = cur.slice(width); }
    }
    lines.push(cur);
    return lines;
  };
  for (const raw of String(text).split('\n')) {
    const bold = /^\*.*\*$/.test(raw.trim()) && raw.trim().length > 1;
    const line = plain(bold ? raw.trim().slice(1, -1) : raw);
    if (bold) out.push(0x1b, 0x45, 0x01);
    for (const l of wrap(line)) { for (const ch of l) out.push(ch.charCodeAt(0)); out.push(0x0a); }
    if (bold) out.push(0x1b, 0x45, 0x00);
  }
  out.push(0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00); // feed, then cut (ignored by printers with no cutter)
  return new Uint8Array(out);
}
