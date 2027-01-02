// How numbers, money and dates are written, in Indonesian or English.
import { dayKey, clock } from './model';
import type { Lang } from './types';

function make(lang: Lang) {
  const isId = lang === 'id';
  const locale = isId ? 'id-ID' : 'en-US';
  const made = new Map<number, Intl.NumberFormat>(); // number formats are slow to make, so each is made once

  /** A plain number with `d` decimals. */
  const fmt = (v: number | null | undefined, d = 0) => {
    let nf = made.get(d);
    if (!nf) made.set(d, (nf = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d })));
    const x = Number(v || 0);
    return nf.format(Object.is(x, -0) || Math.abs(x) < 0.5 * 10 ** -d ? 0 : x);
  };
  /** Rp12.500 */
  const rp = (v: number | null | undefined) => (v == null ? '–' : (v < 0 ? '−' : '') + 'Rp' + fmt(Math.abs(Math.round(v))));
  /** Rp12,5 jt (millions), or Rp1,43 M (billions). Under a million in full, because Rp350.000 is not Rp0,4 jt. */
  const jt = (v: number | null | undefined) => {
    const size = Math.abs(v ?? 0), [unit, d, word] = size < 999.95e6 ? [1e6, 1, isId ? ' jt' : 'M'] as const : [1e9, 2, isId ? ' M' : 'B'] as const;
    return v == null || Math.round(size) < 1e6 ? rp(v) : (v < 0 ? '−' : '') + 'Rp' + fmt(size / unit, d) + word;
  };
  /** +Rp250 or −Rp250 */
  const sg = (v: number | null | undefined) => (v == null ? '–' : (v >= 0 ? '+' : '−') + 'Rp' + fmt(Math.abs(Math.round(v))));
  /** Tonnes from kilos: 1,2 t */
  const tn = (kg: number, d = 1) => fmt(kg / 1000, d) + ' t';
  /** 850 kg, or 1,2 t from a thousand up */
  const kg = (v: number) => (Math.abs(v) >= 1000 ? tn(v) : fmt(v) + ' kg');
  /** Always in kilos, for receipts: 1.250,5 kg */
  const kilos = (v: number) => fmt(v, v % 1 ? 1 : 0) + ' kg';
  const pct = (v: number | null | undefined, d = 1) => (v == null ? '–' : fmt(v, d) + '%');

  const date = (day: string, o: Intl.DateTimeFormatOptions) => new Date(day + 'T12:00:00Z').toLocaleDateString(locale, { ...o, timeZone: 'UTC' });
  const dateLong = (day: string) => date(day, { weekday: 'long', day: 'numeric', month: 'long' });
  const dateShort = (day: string) => date(day, { day: 'numeric', month: 'short' });
  const dateYear = (day: string) => date(day, { day: 'numeric', month: 'short', year: 'numeric' });
  const weekday = (day: string) => date(day, { weekday: 'short' });
  const monthName = (m: number, y: number) => new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' });
  /** Of a day: 'Desember 2026', or only 'Des'. */
  const monthYear = (day: string) => date(day, { month: 'long', year: 'numeric' });
  const monthShort = (day: string) => date(day, { month: 'short' });
  /** A moment as a short date and time in Jakarta: 24 Des 14.05 */
  const when = (ts: string) => `${dateShort(dayKey(ts))} ${clock(ts)}`;
  /** A moment as a date with its year, for receipts: 24 Des 2026 */
  const dateOf = (ts: string) => dateShort(dayKey(ts)) + ' ' + dayKey(ts).slice(0, 4);

  /** The day of a moment, in Jakarta. */
  const dayOf = (ts: string) => dayKey(ts);
  return { isId, dayOf, fmt, rp, jt, sg, tn, kg, kilos, pct, dateLong, dateShort, dateYear, weekday, monthName, monthYear, monthShort, when, dateOf };
}

export type Formats = ReturnType<typeof make>;
const both: Record<Lang, Formats> = { id: make('id'), en: make('en') };
export const formats = (lang: Lang) => both[lang];
