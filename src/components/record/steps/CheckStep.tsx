'use client';

// The last step: everything once more before it is saved. Each line can be changed from here, and what looks like a typing mistake is asked about first.
import type { Flow, StepProps } from '@/lib/flow';
import type { Odd } from '@/lib/flow-check';
import { useApp } from '@/lib/store';
import { Note } from '../../ui/Layout';
import CheckBuy from './CheckBuy';
import CheckMill from './CheckMill';
import { changeOnly } from './CheckParts';
import CheckSell from './CheckSell';

const CHECKS = { buy: CheckBuy, mill: CheckMill, sell: CheckSell };

export default function CheckStep({ odd, ...step }: StepProps & { odd: Odd[] }) {
  const { t } = useApp();
  const Check = CHECKS[step.flow.kind as Exclude<Flow['kind'], 'truck'>];
  return (
    <>
      <h2>{t('check')}</h2>
      {odd.map((o) => (
        <Note key={o.step} tone="warn" icon="warning">
          <b>{o.text}</b>
          <div className="btns"><button type="button" className="btn" data-fixstep={o.step} onClick={() => step.change(changeOnly(o.step))}>{t('changeIt')}</button></div>
        </Note>
      ))}
      <Check {...step} />
    </>
  );
}
