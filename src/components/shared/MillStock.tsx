'use client';

// What is in store, and the paddy bought today.
import { useApp } from '@/lib/store';
import { clock, type MillSnapshot, type StockByItem } from '@/lib/model';
import type { Item } from '@/lib/types';
import { Empty, Heading } from '../ui/Layout';
import { HideButton, Waiting } from '../ui/Row';

export const STOCK_ITEMS: Item[] = ['paddy', 'rice', 'broken', 'bran', 'husk'];
const COLORS: Record<Item, string> = { paddy: 'var(--grain)', rice: 'var(--ink)', broken: 'var(--ink2)', bran: '#b98a4e', husk: 'var(--ink3)' };

/** One bar split by what is in store, with the tonnes of each below it. */
export function StockBars({ stock }: { stock: StockByItem }) {
  const { t, f } = useApp();
  const any = STOCK_ITEMS.some((k) => stock[k] > 0);
  return (
    <>
      <div className="stack">
        {any && STOCK_ITEMS.map((k, i) => <i key={k} style={{ flex: Math.max(0, stock[k]), background: COLORS[k], animationDelay: `${i * 0.08}s` }} />)}
      </div>
      <div className="legend">
        {STOCK_ITEMS.map((k) => (
          <span key={k}><span className="dot" style={{ background: COLORS[k] }} />{t('items')[k]}<b className={stock[k] < -0.05 ? 'neg' : ''}>{f.tn(stock[k], 1)}</b></span>
        ))}
      </div>
    </>
  );
}

/** The stock of one mill, for who may see it. */
export function StockOf({ s }: { s: MillSnapshot }) {
  const { V, t } = useApp();
  if (!V.canAt(s.id, 'stock')) return null;
  return <><Heading top={36}>{t('stock')}</Heading><StockBars stock={s.stock} /></>;
}

/** The paddy bought today at one mill, newest first. */
export function TodaysPurchases({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp();
  if (!V.canAt(s.id, 'buy') && !V.canAt(s.id, 'money')) return null;
  const canHide = V.canAt(s.id, 'hide');
  return (
    <>
      <Heading top={36}>{t('buys')}</Heading>
      {!s.buysToday.length && <Empty>{t('buysNone')}</Empty>}
      {s.buysToday.map((b) => (
        <div key={b.id} className="row">
          <div className="main">
            <div className="t">{V.farmerName(b.farmer_id)}</div>
            <div className="s">{`${clock(b.created_at)} · ${f.fmt(b.net_kg)} kg · ${f.pct(b.moisture_pct)}`}<Waiting r={b} /></div>
          </div>
          <div className="r">{f.rp(b.price_per_kg)}<small>{t('perkg')}</small></div>
          {canHide && !b._pending && <HideButton table="paddy_purchases" id={b.id} className="hide" label={t('hide')} />}
        </div>
      ))}
    </>
  );
}
