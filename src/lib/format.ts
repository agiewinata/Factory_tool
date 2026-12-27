// How numbers, money and dates are written, in Indonesian or English.
import { dayKey, clock } from './model';
import type { Lang } from './types';

const BIG = [{ from: 1e9, unit: 1e9, id: ' miliar', en: 'B' }, { from: 1e7, unit: 1e6, id: ' jt', en: 'M' }];
const SPOKEN = [{ unit: 1e9, id: 'miliar', en: 'billion' }, { unit: 1e6, id: 'juta', en: 'million' }, { unit: 1e3, id: 'ribu', en: 'thousand' }];

function make(lang: Lang) {
  const isId = lang === 'id';
  const locale = isId ? 'id-ID' : 'en-US';
  const made = new Map<number, Intl.NumberFormat>(); // number formats are slow to make, so each is made once

  /** A plain number with `d` decimals. */
  const fmt = (v: number | null | undefined, d = 0) => {
    let nf = made.get(d);
    if (!nf) made.set(d, (nf = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d })));
    const x = Number(v || 0);
    return nf.format(Object.is(x, -0) || Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).replace('-', '−'); // a real minus is easier to see
  };
  /** Rp12.500 */
  const rp = (v: number | null | undefined) => (v == null ? '–' : (v < 0 ? '−' : '') + 'Rp' + fmt(Math.abs(Math.round(v))));
  /** Short from ten million up: Rp12,5 jt, Rp1,2 miliar. Smaller amounts are written in full. */
  const jt = (v: number | null | undefined) => {
    const size = BIG.find((b) => Math.abs(v ?? 0) >= b.from);
    return v == null || !size ? rp(v) : `${v < 0 ? '−' : ''}Rp${fmt(Math.abs(v) / size.unit, 1)}${size[lang]}`;
  };
  /** An amount the way people say it: 45,5 juta. '' when it is too small to need it. */
  const spoken = (v: number) => {
    const size = SPOKEN.find((x) => v >= x.unit);
    if (!size) return '';
    const parts = v / size.unit, d = [0, 1, 2, 3].find((k) => Math.abs(parts - Number(parts.toFixed(k))) < 1e-9);
    return d === undefined || (d > 0 && size.unit === 1e3) ? '' : `${fmt(parts, d)} ${size[lang]}`; // nobody says "13,25 ribu"
  };
  /** A number typed as digits, with the dots in it: 1250000 is 1.250.000 */
  const dots = (digits: string) => (digits ? fmt(Number(digits)) : '');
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
  const monthYear = (day: string) => date(day, { month: 'long', year: 'numeric' });
  const dateFull = (day: string) => date(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const monthName = (m: number, y: number) => new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' });
  /** A moment as a short date and time in Jakarta: 24 Des 14.05 */
  const when = (ts: string) => `${dateShort(dayKey(ts))} ${clock(ts)}`;
  /** A moment as a date with its year, for receipts: 24 Des 2026 */
  const dateOf = (ts: string) => dateShort(dayKey(ts)) + ' ' + dayKey(ts).slice(0, 4);

  /** How long something waits: 45 menit, 2 jam 5 menit */
  const waited = (minutes: number) => {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return [h ? `${h} ${isId ? 'jam' : 'h'}` : '', m || !h ? `${m} ${isId ? 'menit' : 'min'}` : ''].filter(Boolean).join(' ');
  };

  return { isId, fmt, rp, jt, spoken, dots, sg, tn, kg, kilos, pct, dateLong, dateShort, dateYear, dateFull, weekday, monthName, monthYear, when, dateOf, waited };
}

export type Formats = ReturnType<typeof make>;
const both: Record<Lang, Formats> = { id: make('id'), en: make('en') };
export const formats = (lang: Lang) => both[lang];
