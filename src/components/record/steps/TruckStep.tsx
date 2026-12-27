'use client';

// A truck at the gate, all in one step: which mill, its number plate, and whose paddy it brings.
import type { KeyboardEvent } from 'react';
import type { StepProps } from '@/lib/flow';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';
import MillChoice from './MillChoice';
import PeoplePicker from './PeoplePicker';

export default function TruckStep({ flow, change, pickMill }: StepProps & { pickMill: (id: Id) => void }) {
  const { t } = useApp();
  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.closest('.sbody')?.querySelector<HTMLElement>('[data-who-input]')?.focus(); };
  return (
    <>
      <MillChoice flow={flow} pickMill={pickMill} />
      <label className="fld"><span>{t('plate')}</span><input data-plate value={flow.plate} onChange={(e) => change({ plate: e.target.value })} onKeyDown={onEnter} autoComplete="off" maxLength={20} placeholder="E 1234 AB" style={{ textTransform: 'uppercase' }} /></label>
      <h2>{t('whoMaybe')}</h2>
      <PeoplePicker flow={flow} change={change} />
    </>
  );
}
