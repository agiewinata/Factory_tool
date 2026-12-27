'use client';

// What is in store at one mill, below each other. With `big` the paddy and the rice come first, with what they are good for.
import type { MillSnapshot } from '@/lib/model';
import { useApp } from '@/lib/store';
import type { Item } from '@/lib/types';
import { Facts, Lead } from '../ui/Layout';

export const STOCK_ITEMS: Item[] = ['paddy', 'rice', 'broken', 'bran', 'husk'];
const MAIN: Item[] = ['paddy', 'rice'];

export default function StockList({ s, big = false }: { s: MillSnapshot; big?: boolean }) {
  const { V, t, f } = useApp(), { stock, terms, cap } = s;
  const kilos = (k: Item) => f.kilos(Math.round(stock[k])), tone = (k: Item) => (stock[k] < -0.05 ? 'neg' as const : '' as const);
  const perDay = terms.yield && (cap * 1000) / (terms.yield / 100); // the paddy of a full day of milling
  const notes: Partial<Record<Item, string | false | null>> = {
    paddy: !!perDay && stock.paddy > 0 && (stock.paddy < perDay ? t('paddyDay') : t('paddyLasts')(f.fmt(stock.paddy / perDay, 1))),
    rice: V.canAt(s.id, 'money') && terms.sell != null && stock.rice > 0 && t('riceValue')(f.jt(stock.rice * terms.sell)),
  };
  return (
    <>
      {big && MAIN.map((k) => <Lead key={k} label={t('items')[k]} value={kilos(k)} tone={tone(k)} note={notes[k]} />)}
      <Facts rows={STOCK_ITEMS.filter((k) => !big || !MAIN.includes(k)).map((k) => ({ label: t('items')[k], value: kilos(k), tone: tone(k) }))} />
    </>
  );
}
