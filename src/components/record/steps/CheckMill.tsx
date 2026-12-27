'use client';

// Checking a milling result: the yield against what this mill usually gets, and what else came out.
import { useState } from 'react';
import { whoIs, type StepProps } from '@/lib/flow';
import { yieldOf } from '@/lib/flow-check';
import { useApp } from '@/lib/store';
import { editors, Extra, Line, Review } from './CheckParts';

export default function CheckMill({ flow, s, change }: StepProps) {
  const app = useApp(), { V, t, f } = app;
  const usual = s.terms.yield, { paddy, rice, pct, good } = yieldOf(flow, usual);
  const tone = good && pct <= 75 ? 'pos' : 'neg'; // more than 75% does not exist: then a number is wrong
  const edit = editors({ flow, change });
  const [more, setMore] = useState(() => Object.values(flow.extra).some(Boolean));
  return (
    <>
      <Review>
        {V.snaps.length > 1 && <Line label={t('millL')}>{s.name}</Line>}
        <Line label={t('farmer')} edit={edit.who}>{whoIs(app, flow) || t('mixed')}</Line>
        <Line label={t('paddyKg')} edit={edit.to('kg')}>{f.fmt(paddy)} kg</Line>
        <Line label={t('riceKg')} edit={edit.to('rice')}>{f.fmt(rice)} kg</Line>
        <Line label={t('yield')} tone={tone} sum>{f.pct(pct)}</Line>
        {usual != null && <Line label={t('usualYield')}>{f.pct(usual)}</Line>}
      </Review>
      {more ? (
        <div className="pair">
          {(['broken', 'bran', 'husk', 'head'] as const).map((k) => <Extra key={k} name={k} label={t(k === 'head' ? 'headRice' : k)} flow={flow} change={change} />)}
        </div>
      ) : <button type="button" className="link" data-byproducts onClick={() => setMore(true)}>{t('addByproducts')}</button>}
    </>
  );
}
