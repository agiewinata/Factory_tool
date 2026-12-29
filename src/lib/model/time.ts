// Days and the clock, always in Jakarta time.
import { DAY } from './basics.ts';

export type Moment = string | number | Date;

export const TZ = 'Asia/Jakarta';

// Jakarta has been UTC+7 all year, with no summer time, since 1964, so a fixed offset is exact
// and thousands of times faster than asking the browser's time-zone database for every record.
const JKT = 7 * 3600000;
const ms = (ts: Moment): number => (typeof ts === 'number' ? ts : ts instanceof Date ? ts.getTime() : Date.parse(ts));
/** 'YYYY-MM-DD' of a moment, in Jakarta time. */
export function dayKey(ts: Moment): string {
  return new Date(ms(ts) + JKT).toISOString().slice(0, 10);
}
/** Hour 0-23 in Jakarta time. */
export function hourOf(ts: Moment): number {
  return new Date(ms(ts) + JKT).getUTCHours();
}
/** 'HH.MM' in Jakarta time. */
export function clock(ts: Moment): string {
  const d = new Date(ms(ts) + JKT);
  return String(d.getUTCHours()).padStart(2, '0') + '.' + String(d.getUTCMinutes()).padStart(2, '0');
}
/** Day key `k` days before the day key `day`. */
export function addDays(day: string, k: number): string {
  const d = new Date(day + 'T12:00:00Z');
  return new Date(d.getTime() + k * DAY).toISOString().slice(0, 10);
}
/** The first day of a month, counted from January (0) of this year: 12 is January of the next. */
export const monthStart = (year: number, month: number): string => new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
/** Monday is 0, Sunday is 6. */
export const weekdayOf = (day: string): number => (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
/** Whole days from day key a to day key b. */
export function daysBetween(a: string, b: string): number {
  return Math.round(((new Date(b + 'T12:00:00Z') as any) - (new Date(a + 'T12:00:00Z') as any)) / DAY);
}
