'use client';

// The computer design: the menu on the left, the open page next to it, and the box for adding a record on top.
import type { ReactNode } from 'react';
import { closeSheet } from '@/lib/actions';
import { useApp, type WebView } from '@/lib/store';
import RecordSheet from '../record/RecordSheet';
import BooksScreen from '../shared/BooksScreen';
import HistoryScreen from '../shared/HistoryScreen';
import LegalScreen from '../shared/LegalScreen';
import MoneyScreen from '../shared/MoneyScreen';
import WatchScreen from '../shared/WatchScreen';
import AlertsPage from './AlertsPage';
import MarginPage from './MarginPage';
import MillPage from './MillPage';
import Overview from './Overview';
import SettingsPage from './SettingsPage';
import SideMenu from './SideMenu';

/** Which page belongs to which name. The names are the ones goWeb() takes. */
const PAGES: Record<WebView, ReactNode> = {
  overview: <Overview />,
  mill: <MillPage />,
  margin: <MarginPage />,
  alerts: <AlertsPage />,
  more: <SettingsPage />,
  money: <MoneyScreen />,
  history: <HistoryScreen />,
  books: <BooksScreen />,
  watch: <WatchScreen />,
  legal: <LegalScreen />,
};

export default function WebApp() {
  const { S } = useApp();
  const on = S.sheet.on ? ' on' : '';
  return (
    <>
      <aside className="side" id="wside"><SideMenu /></aside>
      {/* The key changes on every move, so each page starts at the top and slides in again. */}
      <main className="wm reveal" id="wm" key={S.nav}>{PAGES[S.wv]}</main>
      <div className="wdlg">
        <div className={`scrim${on}`} id="w-scrim" onClick={closeSheet} />
        <div className={`sheet${on}`} id="w-sheet" role="dialog" aria-modal="true" aria-label="Catat"><RecordSheet /></div>
      </div>
    </>
  );
}
