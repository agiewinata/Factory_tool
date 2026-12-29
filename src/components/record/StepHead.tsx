'use client';

// The top of the sheet: a title, or the back arrow with the steps. Both end with the cross that closes it.
import type { ReactNode } from 'react';
import { useApp } from '@/lib/store';
import { closeSheet } from '@/lib/actions';
import { stepNames, type Flow } from '@/lib/flow';
import Icon from '../ui/Icon';

function CloseButton() {
  const { t } = useApp();
  return <button data-close onClick={closeSheet} aria-label={t('close')}><Icon name="x" /></button>;
}

/** A plain title, for the menu and the forms. */
export function SheetTitle({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="grab" />
      <div className="shd" style={{ justifyContent: 'space-between' }}><h2 style={{ paddingLeft: 10 }}>{children}</h2><CloseButton /></div>
    </>
  );
}

/** The back arrow and where we are: Petani – Berat – Kadar air – Harga – Cek. */
export default function StepHead({ flow, onBack }: { flow: Flow; onBack: () => void }) {
  const { isId } = useApp();
  return (
    <>
      <div className="grab" />
      <div className="shd">
        <button data-sback onClick={onBack} aria-label={isId ? 'Kembali' : 'Back'}><Icon name="back" /></button>
        {flow.wrong ? <span style={{ flex: 1 }} /> : <Stepper flow={flow} />}
        <CloseButton />
      </div>
    </>
  );
}

function Stepper({ flow: { kind, step } }: { flow: Flow }) {
  const { S, t } = useApp();
  const names = stepNames(kind, S.lang);
  if (names.length < 2) return <span style={{ flex: 1 }} />;
  return (
    <div className="stp" style={{ '--f': (step - 1) / (names.length - 1) } as React.CSSProperties} aria-label={`${t('step')} ${step} / ${names.length}`}>
      {names.map((name, i) => (
        <span key={name} className={i + 1 < step ? 'dn' : i + 1 === step ? 'cu' : ''}><i>{i + 1 < step ? <Icon name="ok" /> : i + 1}</i><em>{name}</em></span>
      ))}
    </div>
  );
}
