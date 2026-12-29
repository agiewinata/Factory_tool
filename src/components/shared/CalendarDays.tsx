'use client';

// The days of the profit calendar: a week or month with an amount on every day, small months for longer periods, and one day in detail.
import type { CSSProperties } from 'react';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import type { Mill, OrgData } from '@/lib/types';

const STEPS = 4;
/** Gold for a profit and red for a loss, in four steps up to the biggest day. Nothing milled: no colour. */
function useTint(days: M.DayProfit[]) {
  const most = Math.max(...days.map((d) => (d.active ? Math.abs(d.value ?? 0) : 0)), 1);
  return ({ active, value }: M.DayProfit) => (!active || value == null ? { className: 'pday' }
    : { className: `pday ${value < 0 ? 'bad' : 'good'}`, style: { '--l': Math.max(1, Math.ceil((Math.abs(value) / most) * STEPS)) } as CSSProperties });
}
/** "12 Des: untung Rp4,3 jt", for a screen reader and under the mouse. */
function useDayWords() {
  const { t, f } = useApp();
  return ({ day, active, value }: M.DayProfit) => `${f.dateShort(day)}: ${!active ? t('noMill') : value == null ? t('noData') : `${t(value < 0 ? 'loss' : 'profitW').toLowerCase()} ${f.jt(Math.abs(value))}`}`;
}
/** The first day stands under its own weekday. */
const startAt = (day: string) => ({ gridColumnStart: M.weekdayOf(day) + 1 });

/** A week or a month, Monday first. */
export function DayGrid({ days, tall, today, picked, onPick }: { days: M.DayProfit[]; tall: boolean; today: string; picked: string | null; onPick: (day: string) => void }) {
  const { f } = useApp();
  const tint = useTint(days), words = useDayWords();
  return (
    <div className={`days${tall ? ' tall' : ''}`} key={days[0].day}>
      {M.WEEK.map((day) => <small key={day}>{f.weekday(day)}</small>)}
      {days.map((d, i) => {
        const { className, style } = tint(d);
        return (
          <button
            key={d.day} data-pday={d.day} className={className} aria-pressed={d.day === picked} aria-label={words(d)} disabled={d.day > today} aria-current={d.day === today ? 'date' : undefined}
            style={{ ...style, ...(i ? {} : startAt(d.day)), animationDelay: `${i * 0.012}s` }} onClick={() => onPick(d.day)}
          >
            <span>{Number(d.day.slice(8))}</span>{d.active && d.value != null && <b>{f.fmt(d.value / 1e6, 1).replace('-', '−')}</b>}
          </button>
        );
      })}
    </div>
  );
}

/** 3, 6 or 12 months as small calendars with their own totals. A tap opens that month. */
export function MonthGrid({ days, from, to, today, onPick }: { days: M.DayProfit[]; from: string; to: string; today: string; onPick: (day: string) => void }) {
  const { f } = useApp();
  const tint = useTint(days), words = useDayWords();
  return (
    <div className="months" key={from}>
      {M.monthsBetween(from, to).map((first, k) => {
        const own = days.filter((d) => d.day.slice(0, 7) === first.slice(0, 7)), { rp, days: worked } = M.profitTotal(own);
        return (
          <button key={first} className="reveal" data-pmonth={first} disabled={first > today} style={{ animationDelay: `${k * 0.03}s` }} onClick={() => onPick(first)}>
            <span>{f.monthShort(first)}</span><b className={rp < 0 ? 'neg' : ''}>{worked ? f.jt(rp) : '–'}</b>
            <span className="dots" aria-hidden="true">
              {own.map((d, i) => { const { className, style } = tint(d); return <i key={d.day} className={className} title={words(d)} style={{ ...style, ...(i ? {} : startAt(d.day)) }} />; })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** What happened on the day that was tapped. */
export function DayDetails({ day: d, data, mills }: { day: M.DayProfit; data: OrgData; mills: Mill[] }) {
  const { V, t, f } = useApp();
  const { riceKg, paddyKg, buyKg, saleKg } = M.windowSum(data, mills.map((m) => m.id), d.day, 1);
  const rows: [string, string][] = [
    [t('aMill'), `${f.tn(riceKg)}${paddyKg ? ` · ${f.pct((riceKg / paddyKg) * 100)}` : ''}`],
    ...(V.canSee('buysSee') ? [[t('paddyIn'), f.tn(buyKg)] as [string, string]] : []), [t('riceSold'), f.tn(saleKg)],
  ];
  return (
    <div className="details reveal" key={d.day} data-pdetails>
      <div><span>{f.dateLong(d.day)}</span><b className={!d.active ? '' : (d.value ?? 0) < 0 ? 'neg' : 'pos'}>{d.active ? f.jt(d.value) : t('noMill')}</b></div>
      {rows.map(([name, value]) => <div key={name}><span>{name}</span><b>{value}</b></div>)}
      <p className="lab">{t('calHow')}</p>
    </div>
  );
}
