'use client';

// What is in store at one mill, below each other.
import type { MillSnapshot } from '@/lib/model';
import { useApp } from '@/lib/store';
import type { Item } from '@/lib/types';
import { Facts } from '../ui/Layout';

export const STOCK_ITEMS: Item[] = ['paddy', 'rice', 'broken', 'bran', 'husk'];

export default function StockList({ s }: { s: MillSnapshot }) {
  const { t, f } = useApp();
  return <Facts rows={STOCK_ITEMS.map((k) => ({ label: t('items')[k], value: f.kilos(Math.round(s.stock[k])), tone: s.stock[k] < -0.05 ? 'neg' : '' }))} />;
}
