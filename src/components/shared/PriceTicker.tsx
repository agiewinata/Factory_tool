'use client';

// The line of prices that slides by at the top.
import { useApp } from '@/lib/store';

export default function PriceTicker() {
  const { V, t, f, isId } = useApp();
  const { terms, mill } = V.snap;
  const known: [string, number | null][] = [[t('items').paddy, terms.paddy], [t('items').rice, V.money ? terms.sell : null], ['HPP', mill.hpp_per_kg], ['HET', mill.het_per_kg]];
  const prices = known.filter(([, price]) => price != null);
  // The list is there twice, so it slides on without a gap.
  return (
    <div className="mq" aria-label={isId ? 'Harga 30 hari terakhir' : 'Prices, last 30 days'}>
      <div className="mqi">{[1, 2].map((round) => prices.map(([name, price], i) => <span key={`${round}-${i}`}>{name} <b>{f.rp(price)}</b></span>))}</div>
    </div>
  );
}
