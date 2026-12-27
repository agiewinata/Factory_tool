'use client';

// The last step: everything once more before it is saved, with a few boxes that may stay empty.
import { useApp } from '@/lib/store';
import type { StepProps } from '@/lib/flow';
import CheckBuy from './CheckBuy';
import CheckMill from './CheckMill';
import CheckSell from './CheckSell';

export default function CheckStep(step: StepProps) {
  const { t } = useApp();
  const Check = step.flow.kind === 'buy' ? CheckBuy : step.flow.kind === 'mill' ? CheckMill : CheckSell;
  return <><h2>{t('check')}</h2><Check {...step} /></>;
}
