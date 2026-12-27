'use client';

// The books: expenses, advances to farmers (kasbon) and orders from buyers, each on its own tab.
import { set, useApp } from '@/lib/store';
import { SharedScreen, Tabs } from '../ui/Layout';
import Advances from './Advances';
import Expenses from './Expenses';
import Orders from './Orders';

const PARTS = { exp: Expenses, adv: Advances, ord: Orders };

export default function BooksScreen() {
  const { S, V, t } = useApp();
  // The tab picked last time, or the first one this person may see.
  const tab = V.books.includes(S.book) ? S.book : V.books[0];
  const Part = tab && PARTS[tab];
  return (
    <SharedScreen title={t('booksT')} sub={t('booksS')}>
      {V.books.length > 1 && (
        <Tabs attr="book" items={V.books.map((k) => [k, t('bookTabs')[k]] as const)} value={tab} onPick={(book) => set({ book })} style={{ margin: '16px 0 6px' }} />
      )}
      {Part ? <Part /> : <p className="lab">{t('noPermission')}</p>}
    </SharedScreen>
  );
}
