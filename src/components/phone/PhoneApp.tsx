'use client';

// The phone design: the open page, the menu at the bottom, and what opens on top.
import RecordSheet from '../record/RecordSheet';
import type { DesignProps } from '../web/WebApp';
import PhoneNav from './PhoneNav';

export default function PhoneApp({ name, address, how, children }: DesignProps) {
  return (
    <div id="P">
      {/* The key changes with the address, so each page starts at the top and slides in. */}
      <main key={address} className={`pv ${how}`} id={`p-${name}`}>{children}</main>
      <PhoneNav name={name} />
      <RecordSheet />
    </div>
  );
}
