'use client';

// The line of prices that slides by at the top.
import { useApp } from '@/lib/store';

export default function PriceTicker() {
  const { V, t, f, isId } = useApp();
  const prices: [string, number][] = [];
  for (const s of V.snaps) {
    if (s.terms.paddy != null) prices.push([`${t('items').paddy} ${s.name}`, s.terms.paddy]);
    if (V.money && s.terms.sell != null) prices.push([`${t('items').rice} ${s.name}`, s.terms.sell]);
  }
  const first = V.mills[0];
  if (first) prices.push(['HPP', first.hpp_per_kg], ['HET', first.het_per_kg]);
  // The list is there twice, so it slides on without a gap.
  return (
    <div className="mq" aria-label={isId ? 'Harga 30 hari terakhir' : 'Prices, last 30 days'}>
      <div className="mqi">{[1, 2].map((round) => prices.map(([name, price], i) => <span key={`${round}-${i}`}>{name} <b>{f.rp(price)}</b></span>))}</div>
    </div>
  );
}
