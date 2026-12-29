'use client';

// The last step: everything once more before it is saved, with a few boxes that may stay empty.
// A price that looks like a typing mistake is asked about first (`odd`: what it usually is).
import { useApp } from '@/lib/store';
import { num, stepOf, type StepProps } from '@/lib/flow';
import CheckBuy from './CheckBuy';
import CheckMill from './CheckMill';
import CheckSell from './CheckSell';

export default function CheckStep({ odd, ...step }: StepProps & { odd: number | null }) {
  const { t } = useApp();
  const { kind, wrong } = step.flow;
  const Check = kind === 'buy' ? CheckBuy : kind === 'mill' ? CheckMill : CheckSell;
  return (
    <>
      <h2>{t(wrong ? 'fixT' : 'check')}</h2>
      {wrong && <p className="lab" style={{ marginTop: 6 }}>{t('fixS')}</p>}
      {odd != null && <OddPrice {...step} usual={odd} />}
      <Check {...step} />
    </>
  );
}

function OddPrice({ flow, change, usual }: StepProps & { usual: number }) {
  const { t, f } = useApp();
  return (
    <div className="row odd" role="alert">
      <span className="dot" />
      <div className="main">
        <div className="t">{t('oddPrice')(f.rp(num(flow.price)))}</div>
        <div className="s">{t('oddPriceS')(f.rp(usual))}</div>
        <button className="swap" data-oddprice onClick={() => change({ step: stepOf(flow.kind, 'price'), hop: true })}>{t('changePrice')}</button>
      </div>
    </div>
  );
}
