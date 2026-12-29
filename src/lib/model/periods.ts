// The periods of the profit calendar: a week, a month, 3 or 6 months, or a year of the calendar, now or some time back.
import { addDays, monthStart, weekdayOf } from './time.ts';

export const SPANS = ['week', 'month', 'quarter', 'half', 'year'] as const;
export type Span = (typeof SPANS)[number];
/** Any Monday to Sunday, for the names of the days above a calendar. */
export const WEEK = Array.from({ length: 7 }, (_, i) => addDays('2026-01-05', i));
const MONTHS = { month: 1, quarter: 3, half: 6, year: 12 };

/** First and last day of the week, month ... that `today` is in, or of the one `back` before it. Weeks start on Monday. */
export function spanDays(span: Span, today: string, back = 0): { from: string; to: string } {
  if (span === 'week') {
    const from = addDays(today, -weekdayOf(today) - 7 * back);
    return { from, to: addDays(from, 6) };
  }
  const length = MONTHS[span], [year, month] = today.split('-').map(Number);
  const start = Math.floor((month - 1) / length) * length - back * length;
  return { from: monthStart(year, start), to: addDays(monthStart(year, start + length), -1) };
}
/** How many weeks, months ... back a day is. */
export function spansBack(span: Span, today: string, day: string): number {
  let back = 0;
  while (day < spanDays(span, today, back).from) back++;
  return back;
}
/** The months between two days, as their first days. */
export function monthsBetween(from: string, to: string): string[] {
  const [year, month] = from.split('-').map(Number), out: string[] = [];
  for (let k = month - 1, day = monthStart(year, k); day <= to; day = monthStart(year, ++k)) out.push(day);
  return out;
}
/** The years that a period needs, with the 30 days before it that its first days look back on. */
export function yearsFor(from: string, to: string): number[] {
  const first = Number(addDays(from, -30).slice(0, 4)), last = Number(to.slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}
