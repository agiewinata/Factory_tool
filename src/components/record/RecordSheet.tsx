'use client';

// What stands in the sheet that slides up: the menu, a record being typed, which mill to open, a new mill or a permit.
import { useEffect } from 'react';
import { useApp } from '@/lib/store';
import FlowSheet from './FlowSheet';
import Menu from './Menu';
import NewMill from './NewMill';
import MillSheet from '../shared/MillPicker';
import PermitForm from './PermitForm';

export default function RecordSheet() {
  const { on, n, what } = useApp().S.sheet;

  // Once the sheet is up, the keyboard starts at its first button, unless someone is already in it.
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => {
      const box = document.querySelector('.sheet.on');
      if (box && !box.contains(document.activeElement)) box.querySelector<HTMLElement>('button,input')?.focus({ preventScroll: true });
    }, 350);
    return () => clearTimeout(timer);
  }, [on, n]);

  // n is new on every opening, so each one starts fresh. While the sheet slides away its content stays.
  switch (what?.kind) {
    case 'menu': return <Menu key={n} />;
    case 'flow': return <FlowSheet key={n} start={what} />;
    case 'mills': return <MillSheet key={n} />;
    case 'newmill': return <NewMill key={n} />;
    case 'permit': return <PermitForm key={n} permit={what.permit} renew={what.renew} />;
    default: return null;
  }
}
