'use client';

// The profit of a week, a month ... up to a year: how much it adds up to, and a calendar that shows which days made or lost money.
// The slider picks how long, the arrows go back in time, and a tap on a day or month opens it.
import { useState, type CSSProperties } from 'react';
import * as M from '@/lib/model';
import { useDays } from '@/lib/older';
import { set, useApp } from '@/lib/store';
import type { Mill } from '@/lib/types';
import Icon from '../ui/Icon';
import { Roll } from '../ui/motion';
import { DayDetails, DayGrid, MonthGrid } from './CalendarDays';

/** `mills`: the open mill, or all of them together. */
export default function ProfitCalendar({ mills }: { mills: Mill[] }) {
  const { S, V, t, f } = useApp();
  const { span, back } = S;
  const { from, to } = M.spanDays(span, V.day, back), before = M.spanDays(span, V.day, back + 1);
  // A period that is still going on is compared with as many days of the one before it.
  const passed = M.daysBetween(from, to < V.day ? to : V.day), same = M.addDays(before.from, passed);
  const until = same < before.to ? same : before.to;
  const { data, ready, failed } = useDays(before.from, to);
  const [picked, setPicked] = useState<string | null>(null);

  const days = M.profitDays(data, mills, from, to), total = M.profitTotal(days), last = M.profitTotal(M.profitDays(data, mills, before.from, until));
  const open = days.find((d) => d.day === picked);
  const show = (choice: { span?: M.Span; back?: number }) => { set(choice); setPicked(null); };
  const long = span === 'week' || span === 'month';
  return (
    <div className="pcal" data-pcal={span}>
      <SpanSlider span={span} onPick={(next) => show({ span: next, back: 0 })} />
      <div className="top">
        <div>
          <span className="lab" data-pcal-when>{periodName(f, span, from, to)}</span>
          <Roll id="pcal-v" className={total.rp < 0 ? 'neg' : ''} text={f.jt(total.rp)} />
        </div>
        <nav>
          <button data-pcal-back onClick={() => show({ back: back + 1 })} aria-label={t('calBack')}><Icon name="back" /></button>
          <button data-pcal-next disabled={!back} onClick={() => show({ back: back - 1 })} aria-label={t('calNext')}><Icon name="chev" /></button>
        </nav>
      </div>
      <p className="lab">{ready ? <Summary total={total} last={last} span={span} running={to >= V.day} /> : t(failed ? 'calNoSignal' : 'loading')}</p>
      {long
        ? <DayGrid days={days} tall={span === 'week'} today={V.day} picked={picked} onPick={(day) => setPicked(day === picked ? null : day)} />
        : <MonthGrid days={days} from={from} to={to} today={V.day} onPick={(day) => show({ span: 'month', back: M.spansBack('month', V.day, day) })} />}
      {open && <DayDetails day={open} data={data} mills={mills} />}
      <Legend millions={long} />
      {mills.length > 1 && <PerMill mills={mills} profitOf={(m) => M.profitTotal(M.profitDays(data, [m], from, to)).rp} />}
    </div>
  );
}

/** "Desember 2026", "Okt – Des 2026", "2026" or "21 Des – 27 Des". */
function periodName(f: ReturnType<typeof useApp>['f'], span: M.Span, from: string, to: string) {
  if (span === 'week') return `${f.dateShort(from)} – ${f.dateShort(to)}`;
  if (span === 'year') return from.slice(0, 4);
  return span === 'month' ? f.monthYear(from) : `${f.monthShort(from)} – ${f.monthShort(to)} ${to.slice(0, 4)}`;
}

/** Week, month, 3 months, 6 months, year: slide, or tap a word. */
function SpanSlider({ span, onPick }: { span: M.Span; onPick: (span: M.Span) => void }) {
  const { t } = useApp(), names = t('spans'), at = M.SPANS.indexOf(span), last = M.SPANS.length - 1;
  return (
    <div className="spans">
      <input
        type="range" min={0} max={last} step={1} value={at} data-span={span} aria-label={t('spanL')} aria-valuetext={names[span]}
        onChange={(e) => onPick(M.SPANS[Number(e.currentTarget.value)])} style={{ '--p': `${(at / last) * 100}%` } as CSSProperties}
      />
      <div>{M.SPANS.map((k) => <button key={k} data-pick-span={k} tabIndex={-1} aria-pressed={k === span} onClick={() => onPick(k)}>{names[k]}</button>)}</div>
    </div>
  );
}

/** "18 of 21 days made a profit · Rp12 jt more than last month". */
function Summary({ total, last, span, running }: { total: M.ProfitTotal; last: M.ProfitTotal; span: M.Span; running: boolean }) {
  const { t, f } = useApp();
  if (!total.days) return t('calNone');
  const more = total.rp - last.rp;
  return (
    <>
      {t('calN')(total.good, total.days)}
      {last.days > 0 && <> · <span className={more < 0 ? 'neg' : 'pos'}>{t(more < 0 ? 'calLess' : 'calMore')(f.jt(Math.abs(more)))}</span> {t('calThan')(t('spansBefore')[span], running)}</>}
    </>
  );
}

function Legend({ millions }: { millions: boolean }) {
  const { t } = useApp();
  return (
    <div className="key">
      {[4, 2, 1].map((l) => <i key={`-${l}`} className="pday bad" style={{ '--l': l } as CSSProperties} />)}<span>{t('loss')}</span>
      {[1, 2, 4].map((l) => <i key={l} className="pday good" style={{ '--l': l } as CSSProperties} />)}<span>{t('profitW')}</span>
      {millions && <span className="unit">{t('calUnit')}</span>}
    </div>
  );
}

/** What each mill adds to the total. */
function PerMill({ mills, profitOf }: { mills: Mill[]; profitOf: (m: Mill) => number }) {
  const { f } = useApp();
  const rows = mills.map((m) => ({ id: m.id, name: m.name, rp: profitOf(m) })), most = Math.max(...rows.map((r) => Math.abs(r.rp)), 1);
  return (
    <div className="permill">
      {rows.map((r) => (
        <div key={r.id} className="e-mf">
          <span>{r.name}</span><span className="t"><i style={{ width: `${(Math.abs(r.rp) / most) * 100}%`, background: r.rp < 0 ? 'var(--bad)' : 'var(--grain)' }} /></span><b className={r.rp < 0 ? 'neg' : ''}>{f.jt(r.rp)}</b>
        </div>
      ))}
    </div>
  );
}
