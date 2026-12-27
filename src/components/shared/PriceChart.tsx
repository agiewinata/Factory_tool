'use client';

// The average paddy price of the last 30 days, with the government price (HPP) and our break-even price as lines.
import { useApp } from '@/lib/store';
import { breakEven, type DayPrice } from '@/lib/model';
import { Empty, Hint } from '../ui/Layout';

/** A line through the days that have a price. A day without one is passed over. */
function linePath(days: DayPrice[], x: (i: number) => number, y: (price: number) => number) {
  const points = days.flatMap(({ price }, i) => (price == null ? [] : [`${x(i).toFixed(1)} ${y(price).toFixed(1)}`]));
  return `M${points.join('L')}`;
}

export default function PriceChart() {
  const { S, V, t, f } = useApp();
  const days = V.prices;
  const prices = days.map((d) => d.price).filter((p) => p != null);
  if (!prices.length) return <Empty>{t('noData')}</Empty>;

  const even = V.money && S.calc ? breakEven(S.calc) : null;
  const hpp = V.mills[0]?.hpp_per_kg ?? null;
  const all = [...prices, even, hpp].filter((p) => p != null);
  const low = Math.min(...all) * 0.97, high = Math.max(...all) * 1.02;
  const y = (price: number) => 118 - ((price - low) / (high - low)) * 108;
  const x = (i: number) => (i / (days.length - 1)) * 270;

  const last = prices[prices.length - 1], lastDay = days.findLastIndex((d) => d.price != null);
  return (
    <>
      <p>{t('priceLast')(f.rp(last), f.dateShort(days[lastDay].day))}</p>
      <svg className="pchart" viewBox="0 0 330 140" role="img" aria-label={t('price30')}>
        {!!hpp && <><line x1="0" x2="270" y1={y(hpp)} y2={y(hpp)} /><text x="276" y={y(hpp) + 4}>HPP</text></>}
        {even != null && <><line className="max" x1="0" x2="270" y1={y(even)} y2={y(even)} /><text className="max" x="276" y={y(even) + 4}>{t('impas')}</text></>}
        <path className="ln" d={linePath(days, x, y)} />
        <circle cx={x(lastDay)} cy={y(last)} r="4" fill="var(--ink)" />
        <text x="0" y="138">{f.dateShort(days[0].day)}</text><text x="270" y="138" textAnchor="end">{t('todayW')}</text>
      </svg>
      <Hint>{t('price30Note')(f.rp(hpp ?? 0))}</Hint>
    </>
  );
}
