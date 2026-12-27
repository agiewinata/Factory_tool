'use client';

// The phone design: ten screens of which one is open, the menu at the bottom and the sheet to add a record.
import type { ComponentType } from 'react';
import { useApp, type PhoneView } from '@/lib/store';
import { closeSheet } from '@/lib/actions';
import RecordSheet from '../record/RecordSheet';
import MoneyScreen from '../shared/MoneyScreen';
import HistoryScreen from '../shared/HistoryScreen';
import BooksScreen from '../shared/BooksScreen';
import WatchScreen from '../shared/WatchScreen';
import LegalScreen from '../shared/LegalScreen';
import HomeScreen from './HomeScreen';
import MillScreen from './MillScreen';
import MarginScreen from './MarginScreen';
import AlertsScreen from './AlertsScreen';
import MoreScreen from './MoreScreen';
import PhoneNav from './PhoneNav';

const SCREENS: readonly (readonly [PhoneView, ComponentType])[] = [
  ['home', HomeScreen], ['mill', MillScreen], ['margin', MarginScreen], ['alerts', AlertsScreen], ['more', MoreScreen],
  ['money', MoneyScreen], ['history', HistoryScreen], ['books', BooksScreen], ['watch', WatchScreen], ['legal', LegalScreen],
];

export default function PhoneApp() {
  const { S } = useApp();
  const on = S.sheet.on ? ' on' : '';
  return (
    <div className="ph" id="ph">
      {SCREENS.map(([v, Screen]) => (v === S.pv
        // A new key on every move, so the screen starts at the top and slides in again.
        ? <section key={`${v}-${S.nav}`} className={`pv ${S.how}`} id={`p-${v}`}><Screen /></section>
        : <section key={v} className="pv" id={`p-${v}`} hidden />))}
      <PhoneNav />
      <div className={`scrim${on}`} id="p-scrim" onClick={closeSheet} />
      <div className={`sheet${on}`} id="p-sheet" role="dialog" aria-modal="true" aria-label="Catat"><RecordSheet /></div>
    </div>
  );
}
