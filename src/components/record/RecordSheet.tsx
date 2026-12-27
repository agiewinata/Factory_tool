'use client';

// What opens on top of a page: the menu for recording something, a record being typed, a record that was opened, or a form.
import { useEffect, useRef } from 'react';
import { leaveSheet, markTyped } from '@/lib/actions';
import { useApp, type SheetContent } from '@/lib/store';
import FlowSheet from './FlowSheet';
import FormSheet from './FormSheet';
import Menu from './Menu';
import OpenRecord from './OpenRecord';
import PaySheet from './PaySheet';
import RecordsSheet from './RecordsSheet';
import PermitForm from './forms/PermitForm';

type Kinds = { [K in SheetContent['kind']]: (what: Extract<SheetContent, { kind: K }>) => React.ReactNode };
const SHEETS: Kinds = {
  menu: () => <Menu />,
  flow: (what) => <FlowSheet start={what} />,
  record: (what) => <OpenRecord table={what.table} id={what.id} />,
  records: (what) => <RecordsSheet {...what} />,
  pay: (what) => <PaySheet side={what.side} ids={what.ids} left={what.left} />,
  form: (what) => <FormSheet form={what.form} id={what.id} />,
  permit: (what) => <PermitForm permit={what.permit} renew={what.renew} />,
};

export default function RecordSheet() {
  const { S: { sheet: { on, n, what }, mode }, t } = useApp();
  const box = useRef<HTMLDivElement>(null);

  // The keyboard starts in the sheet: on a computer in its first box, on a phone at its top (or the letters would cover half of it).
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => {
      const first = mode === 'web' && box.current?.querySelector<HTMLElement>('input:not([type=hidden]):not([type=date]):not([type=file]):not([type=checkbox])');
      if (!box.current?.contains(document.activeElement)) (first || box.current)?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [on, n, mode]);

  const show = what && (SHEETS[what.kind] as (w: SheetContent) => React.ReactNode);
  return (
    <>
      <div className={on ? 'scrim on' : 'scrim'} onClick={leaveSheet} />
      {/* n is new on every opening, so each one starts fresh. While the sheet slides away its content stays. */}
      <div className={on ? 'sheet on' : 'sheet'} id="sheet" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('add')} onInput={markTyped}>
        {what && <div key={n}>{show?.(what)}</div>}
      </div>
    </>
  );
}
