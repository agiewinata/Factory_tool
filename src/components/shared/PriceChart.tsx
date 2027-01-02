'use client';

// The average paddy price of the last 30 days, with the government price (HPP) and our break-even price as lines.
import { useApp } from '@/lib/store';
import { breakEven, type DayPrice } from '@/lib/model';
import { Empty } from '../ui/Layout';

/** A line through the days that have a price; it breaks where a day has none. */
function linePath(days: DayPrice[], x: (i: number) => number, y: (price: number) => number) {
  return days.map(({ price }, i) => (price == null ? '' : `${i > 0 && days[i - 1].price != null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(price).toFixed(1)}`)).filter(Boolean).join(' ');
}

export default function PriceChart() {
  const { S, V, t, f } = useApp();
  const days = V.prices;
  const prices = days.map((d) => d.price).filter((p) => p != null);
  if (!prices.length) return <Empty>{t('noData')}</Empty>;

  const even = V.money && S.calc ? breakEven(S.calc) : null;
  const hpp = V.mill.hpp_per_kg;
  const all = [...prices, even, hpp].filter((p) => p != null);
  const low = Math.min(...all) * 0.97, high = Math.max(...all) * 1.02;
  // Both in percent of the drawing. It stretches with the page; the words are ordinary text on top of it, so they keep their size.
  const y = (price: number) => 100 - ((price - low) / (high - low)) * 100;
  const x = (i: number) => (i / (days.length - 1)) * 100;
  const levels = [{ name: 'HPP', price: hpp, line: 'hp' }, { name: t('impas'), price: even, line: 'be' }].flatMap((l) => (l.price ? [{ ...l, at: y(l.price) }] : []));

  const last = prices[prices.length - 1], lastDay = days.findLastIndex((d) => d.price != null);
  const cheap = even != null && last <= even;
  return (
    <>
      <div className="e-hd">
        <span className="e-big">{f.rp(last)}</span>
        {even != null && <span className={`lab ${cheap ? 'pos' : 'neg'}`}>{cheap ? t('belowBe') : t('aboveBe')}</span>}
      </div>
      <div className="e-pc" role="img" aria-label={t('price30')}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {levels.map((l) => <line key={l.line} className={l.line} x1="0" x2="100" y1={l.at} y2={l.at} />)}
          <path className="ln" d={linePath(days, x, y)} />
        </svg>
        {levels.map((l) => <span key={l.line} className={l.line} style={{ top: `${l.at}%` }}>{l.name}</span>)}
        <i style={{ left: `${x(lastDay)}%`, top: `${y(last)}%` }} />
        <small>{f.dateShort(days[0].day)}</small><small>{t('todayW')}</small>
      </div>
      <p className="e-note">{t('price30Note')}</p>
    </>
  );
}
