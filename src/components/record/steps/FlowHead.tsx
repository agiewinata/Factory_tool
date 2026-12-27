'use client';

// The top of a record being typed: the way back, where we are ("Langkah 2 dari 5: Berat") with a line that fills up, and the cross.
import type { CSSProperties } from 'react';
import { stepNames, type Flow } from '@/lib/flow';
import { useApp } from '@/lib/store';
import SheetHead from '../SheetHead';

export default function FlowHead({ flow: { kind, step, fix }, onBack }: { flow: Flow; onBack: () => void }) {
  const { S, t } = useApp();
  const names = stepNames(kind, S.lang), many = names.length > 1;
  const title = fix ? t('fixT') : t('addKinds')[kind][0];
  if (!many) return <SheetHead title={title} onBack={onBack} />;
  return (
    <SheetHead onBack={onBack} title={(
      <p className="where"><span>{title}, <b>{t('stepOf')(step, names.length)}</b></span><i style={{ '--f': `${(step / names.length) * 100}%` } as CSSProperties} /></p>
    )} />
  );
}
