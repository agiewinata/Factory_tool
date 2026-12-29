// The text of a receipt (nota) to send to a farmer or buyer, for example on WhatsApp.
import type { Lang } from './types';

export interface ReceiptFormats { rp(v: number): string; kgs(v: number): string; pct(v: number): string; date(ts: string): string; clock(ts: string): string }
export interface ReceiptContext {
  company: string; mill: string; who: string; lang: Lang; f: ReceiptFormats;
  item?: string; advanceLeft?: number | null;
}

/** Turns an Indonesian phone number into the form WhatsApp links need (62...), or '' if there is none. */
export function waNumber(phone: string | null | undefined): string {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d.length >= 9 && d.length <= 15 ? d : '';
}

/** A WhatsApp link that opens a chat with the text ready to send. Without a number, WhatsApp asks who to send it to. */
export function waLink(phone: string | null | undefined, text: string): string {
  const nr = waNumber(phone);
  // A broken character in a name must not stop the screen from drawing.
  const safe = String(text).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
  return `https://wa.me/${nr}?text=${encodeURIComponent(safe)}`;
}

/**
 * kind: 'buy' or 'sell'. r: the record. ctx: { company, mill, who, lang, f: { rp, kg, pct, date, clock } }.
 */
export function receiptText(kind: 'buy' | 'sell', r: Record<string, any>, ctx: ReceiptContext): string {
  const id = ctx.lang === 'id';
  const { rp, kgs, pct, date, clock } = ctx.f;
  const no = String(r.id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
  const lines: string[] = [];
  if (kind === 'buy') {
    const gross = Number(r.gross_kg), ded = Number(r.deduction_kg || 0), net = gross - ded;
    lines.push(id ? '*Nota pembelian gabah*' : '*Paddy purchase receipt*');
    lines.push(`${ctx.company} · ${ctx.mill}`);
    lines.push(`${date(r.created_at)}, ${clock(r.created_at)}`);
    lines.push('');
    lines.push(`${id ? 'Petani' : 'Farmer'}: ${ctx.who}`);
    lines.push(`${id ? 'Berat kotor' : 'Gross weight'}: ${kgs(gross)}`);
    if (ded) lines.push(`${id ? 'Potongan' : 'Deduction'}: ${kgs(ded)}`);
    lines.push(`${id ? 'Berat bersih' : 'Net weight'}: ${kgs(net)}`);
    lines.push(`${id ? 'Kadar air' : 'Moisture'}: ${pct(Number(r.moisture_pct))}`);
    lines.push(`${id ? 'Harga' : 'Price'}: ${rp(r.price_per_kg)}/kg`);
    const total = Math.round(net * Number(r.price_per_kg)), adv = Number(r.advance_rp || 0);
    if (adv > 0) {
      lines.push(`Total: ${rp(total)}`);
      lines.push(`${id ? 'Potong kasbon' : 'Advance repaid'}: ${rp(adv)}`);
      lines.push(`*${id ? 'Dibayar' : 'To pay'}: ${rp(total - adv)}*`);
      if (ctx.advanceLeft != null) lines.push(`${id ? 'Sisa kasbon' : 'Advance left'}: ${rp(ctx.advanceLeft)}`);
    } else lines.push(`*Total: ${rp(total)}*`);
  } else {
    const kg = Number(r.kg);
    lines.push(id ? '*Nota penjualan*' : '*Sales receipt*');
    lines.push(`${ctx.company} · ${ctx.mill}`);
    lines.push(`${date(r.created_at)}, ${clock(r.created_at)}`);
    lines.push('');
    lines.push(`${id ? 'Pembeli' : 'Buyer'}: ${ctx.who}`);
    lines.push(`${id ? 'Barang' : 'Item'}: ${ctx.item}`);
    lines.push(`${id ? 'Berat' : 'Weight'}: ${kgs(kg)}`);
    lines.push(`${id ? 'Harga' : 'Price'}: ${rp(r.price_per_kg)}/kg`);
    lines.push(`*Total: ${rp(Math.round(kg * Number(r.price_per_kg)))}*`);
  }
  lines.push(`${id ? 'Status' : 'Status'}: ${r.paid ? (id ? 'Lunas' : 'Paid') : (id ? 'Belum dibayar' : 'Not paid yet')}`);
  lines.push(`No: ${no}`);
  return lines.join('\n');
}
