'use client';

// The computer design: the menu on the left, the open page next to it, and the box that opens on top.
import type { ReactNode } from 'react';
import type { PageName } from '@/lib/pages';
import RecordSheet from '../record/RecordSheet';
import SideMenu from './SideMenu';

/** What both designs get: the open page (`children`), its name and address, and how it comes in. */
export interface DesignProps { name?: PageName; address: string; how: string; children: ReactNode }

export default function WebApp({ name, address, children }: DesignProps) {
  return (
    <div id="W">
      <aside className="side" id="wside"><SideMenu name={name} /></aside>
      {/* The key changes with the address, so each page starts at the top. */}
      <main className="wm" id="wm" key={address}>{children}</main>
      <div className="wdlg"><RecordSheet /></div>
    </div>
  );
}
