'use client';

// A truck at the gate, all in one step: which mill, its number plate, and whose paddy it brings.
import { useApp } from '@/lib/store';
import type { StepProps } from '@/lib/flow';
import type { Id } from '@/lib/types';
import MillChoice from './MillChoice';
import PeoplePicker from './PeoplePicker';

export default function TruckStep({ flow, change, pickMill }: StepProps & { pickMill: (id: Id) => void }) {
  const { t } = useApp();
  return (
    <>
      <h2>{t('aTruck')}</h2>
      <MillChoice flow={flow} pickMill={pickMill} />
      <label className="fld"><span>{t('plate')}</span><input data-plate value={flow.plate} onChange={(e) => change({ plate: e.target.value })} autoComplete="off" maxLength={20} style={{ textTransform: 'uppercase' }} /></label>
      <h2 style={{ marginTop: 10 }}>{t('who')} <span className="lab">({t('optional')})</span></h2>
      <PeoplePicker flow={flow} change={change} />
    </>
  );
}
