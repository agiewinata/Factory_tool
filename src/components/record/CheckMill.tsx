'use client';

// Checking a milling result: the yield against what this mill usually gets, and what else came out.
import { useApp } from '@/lib/store';
import { whoIs, type StepProps } from '@/lib/flow';
import { yieldOf } from '@/lib/flow-check';
import { editor, Extra, Line, Review, Total } from './CheckParts';

export default function CheckMill({ flow, s, change }: StepProps) {
  const app = useApp();
  const { t, f } = app;
  const usual = s.terms.yield;
  const { paddy, rice, pct, good } = yieldOf(flow, usual);
  const tone = good ? 'pos' : 'neg', edit = editor({ flow, change });
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('farmer')} edit={edit('who')}>{whoIs(app, flow) || t('mixed')}</Line>
        <Line label={t('paddyKg')} edit={edit('kg')}>{f.fmt(paddy)} kg</Line>
        <Line label={t('riceKg')} edit={edit('rice')}>{f.fmt(rice)} kg</Line>
        <Total label={t('yield')} tone={tone}>{f.pct(pct)}</Total>
        {usual != null && <Line label={t('against')} tone={tone}>{pct >= usual ? '+' : ''}{f.fmt(pct - usual, 1)} {t('points')}</Line>}
      </Review>
      <div className="two"><Extra name="broken" label={t('broken')} flow={flow} change={change} /><Extra name="bran" label={t('bran')} flow={flow} change={change} /></div>
      <div className="two"><Extra name="husk" label={t('husk')} flow={flow} change={change} /><Extra name="head" label={t('headRice')} flow={flow} change={change} /></div>
    </>
  );
}
