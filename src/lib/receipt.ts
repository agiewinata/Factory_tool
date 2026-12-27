// The text of a receipt (nota) to send to a farmer or buyer, for example on WhatsApp.
import type { Lang } from './types';

export interface ReceiptFormats { rp(v: number): string; kgs(v: number): string; pct(v: number): string; date(ts: string): string; clock(ts: string): string }
export interface ReceiptContext {
  company: string; mill: string; who: string; lang: Lang; f: ReceiptFormats;
  item?: string; advanceLeft?: number | null;
  /** Everything that was paid of it, oldest first. */
  payments?: { amount: number; how: 'cash' | 'transfer'; at: string }[];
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

const WORDS = {
  id: {
    buy: 'Nota pembelian gabah', sell: 'Nota penjualan', farmer: 'Petani', buyer: 'Pembeli', item: 'Barang', gross: 'Berat kotor', off: 'Potongan', net: 'Berat bersih', weight: 'Berat',
    moisture: 'Kadar air', price: 'Harga', kept: 'Potong kasbon', toPay: 'Harus dibayar', left: 'Sisa kasbon', paid: 'Lunas', open: 'Belum dibayar', got: 'Dibayar', rest: 'Sisa', cash: 'tunai', transfer: 'transfer',
  },
  en: {
    buy: 'Paddy purchase receipt', sell: 'Sales receipt', farmer: 'Farmer', buyer: 'Buyer', item: 'Item', gross: 'Gross weight', off: 'Deduction', net: 'Net weight', weight: 'Weight',
    moisture: 'Moisture', price: 'Price', kept: 'Advance repaid', toPay: 'To pay', left: 'Advance left', paid: 'Paid', open: 'Not paid yet', got: 'Paid', rest: 'Still open', cash: 'cash', transfer: 'transfer',
  },
};

/** The receipt of a purchase ('buy') or a sale ('sell'), line by line. A line that does not apply is left out. */
export function receiptText(kind: 'buy' | 'sell', r: Record<string, any>, { company, mill, who, lang, f, item, advanceLeft, payments = [] }: ReceiptContext): string {
  const w = WORDS[lang], { rp, kgs, pct } = f;
  const gross = Number(r.gross_kg ?? r.kg), off = Number(r.deduction_kg || 0), net = gross - off;
  const total = Math.round(net * Number(r.price_per_kg)), kept = Number(r.advance_rp || 0), due = total - kept;
  const goods = kind === 'buy'
    ? [`${w.farmer}: ${who}`, `${w.gross}: ${kgs(gross)}`, off && `${w.off}: ${kgs(off)}`, `${w.net}: ${kgs(net)}`, `${w.moisture}: ${pct(Number(r.moisture_pct))}`]
    : [`${w.buyer}: ${who}`, `${w.item}: ${item}`, `${w.weight}: ${kgs(gross)}`];
  const money = kept > 0
    ? [`Total: ${rp(total)}`, `${w.kept}: ${rp(kept)}`, `*${w.toPay}: ${rp(due)}*`, advanceLeft != null && `${w.left}: ${rp(advanceLeft)}`]
    : [`*Total: ${rp(total)}*`];
  // Paid in one go is one line; paid in parts, every payment has its own.
  const inParts = payments.length > (r.paid ? 1 : 0), rest = due - payments.reduce((sum, p) => sum + p.amount, 0);
  const paid = [
    ...(inParts ? payments.map((p) => `${w.got} ${f.date(p.at)}: ${rp(p.amount)}, ${w[p.how]}`) : []),
    !r.paid && inParts ? `*${w.rest}: ${rp(rest)}*` : `Status: ${r.paid ? w.paid : w.open}${payments.length === 1 && r.paid ? `, ${w[payments[0].how]}` : ''}`,
  ];
  const no = String(r.id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
  const lines = [`*${w[kind]}*`, `${company} · ${mill}`, `${f.date(r.created_at)}, ${f.clock(r.created_at)}`, '', ...goods, `${w.price}: ${rp(r.price_per_kg)}/kg`, ...money, ...paid, `No: ${no}`];
  return lines.filter((line) => typeof line === 'string').join('\n');
}
