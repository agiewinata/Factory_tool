'use client';

// The phone design: the open page, the menu at the bottom, and the sheet to add a record.
import { closeSheet } from '@/lib/actions';
import { useApp } from '@/lib/store';
import RecordSheet from '../record/RecordSheet';
import type { DesignProps } from '../web/WebApp';
import PhoneNav from './PhoneNav';

export default function PhoneApp({ name, address, how, children }: DesignProps) {
  const { S } = useApp();
  const on = S.sheet.on ? ' on' : '';
  return (
    <div id="P">
      <div className="ph" id="ph">
        {/* The key changes with the address, so each page starts at the top and slides in. */}
        <section key={address} className={`pv ${how}`} id={`p-${name}`}>{children}</section>
        <PhoneNav name={name} />
        <div className={`scrim${on}`} id="p-scrim" onClick={closeSheet} />
        <div className={`sheet${on}`} id="p-sheet" role="dialog" aria-modal="true" aria-label="Catat"><RecordSheet /></div>
      </div>
    </div>
  );
}
