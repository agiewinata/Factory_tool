'use client';

// The computer design: the menu on the left, the open page next to it, and the box for adding a record on top.
import type { ReactNode } from 'react';
import { closeSheet } from '@/lib/actions';
import type { PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import RecordSheet from '../record/RecordSheet';
import SideMenu from './SideMenu';

/** What both designs get: the open page (`children`), its name and address, and how it comes in. */
export interface DesignProps { name?: PageName; address: string; how: string; children: ReactNode }

export default function WebApp({ name, address, children }: DesignProps) {
  const { S } = useApp();
  const on = S.sheet.on ? ' on' : '';
  return (
    <div id="W">
      <aside className="side" id="wside"><SideMenu name={name} /></aside>
      {/* The key changes with the address, so each page starts at the top and slides in. */}
      <main className="wm reveal" id="wm" key={address}>{children}</main>
      <div className="wdlg">
        <div className={`scrim${on}`} id="w-scrim" onClick={closeSheet} />
        <div className={`sheet${on}`} id="w-sheet" role="dialog" aria-modal="true" aria-label="Catat"><RecordSheet /></div>
      </div>
    </div>
  );
}
