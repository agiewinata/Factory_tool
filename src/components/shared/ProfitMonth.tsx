'use client';

// A month as a normal calendar, with the profit of each day in it.
import { useMemo, useState } from 'react';
import * as M from '@/lib/model';
import { toneOf } from '@/lib/lines';
import { useApp } from '@/lib/store';
import { Hint } from '../ui/Layout';
import Icon from '../ui/Icon';

const MOST_BACK = 2; // the records on this phone go back about three months

/** The days of a month: '2026-12-01' and on, with the empty places before the first Monday. */
function daysOf(month: string) {
  const [y, m] = month.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { before: (first.getUTCDay() + 6) % 7, days: Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`) };
}
const monthBack = (day: string, back: number) => { const [y, m] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 7); };

/** `start`: how many months back it opens. */
export default function ProfitMonth({ start = 0 }: { start?: number }) {
  const { V, data, t, f } = useApp();
  const [back, setBack] = useState(start);
  const month = monthBack(V.day, back), { before, days } = daysOf(month);
  const profits = useMemo(() => new Map(daysOf(month).days.filter((d) => d <= V.day).map((d) => {
    const each = V.mills.map((m) => M.dayProfit(data, m, d) ?? 0);
    return [d, each.reduce((a, b) => a + b, 0)];
  })), [data, V.mills, V.day, month]);
  const weekdays = Array.from({ length: 7 }, (_, i) => f.weekday(`2026-06-0${i + 1}`)); // June 1st 2026 is a Monday
  return (
    <section className="sec">
      <div className="month">
        <button className="iconbtn" data-monthback disabled={back >= MOST_BACK} aria-label={t('monthBefore')} onClick={() => setBack(back + 1)}><Icon name="back" /></button>
        <h2>{f.monthYear(`${month}-15`)}</h2>
        <button className="iconbtn" data-monthnext disabled={!back} aria-label={t('monthAfter')} onClick={() => setBack(back - 1)}><Icon name="chev" /></button>
      </div>
      <div className="cal">
        {weekdays.map((w) => <span key={w}>{w}</span>)}
        {Array.from({ length: before }, (_, i) => <div key={i} className="off" />)}
        {days.map((d) => {
          const v = profits.get(d);
          return <div key={d} className={d === V.day ? 'now' : undefined}>{Number(d.slice(8))}{!!v && <b className={toneOf(v)}>{f.fmt(v / 1e6, 1)}</b>}</div>;
        })}
      </div>
      <Hint>{t('calHint')}</Hint>
    </section>
  );
}
