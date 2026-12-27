'use client';

// Checking a milling result: the yield against what this mill usually gets, and what else came out.
import { useApp } from '@/lib/store';
import { whoIs, yieldOf, type StepProps } from '@/lib/flow';
import { Extra, Line, Review, Total } from './CheckParts';

export default function CheckMill({ flow, s, change }: StepProps) {
  const app = useApp();
  const { t, f } = app;
  const usual = s.terms.yield;
  const { paddy, rice, pct, good } = yieldOf(flow, usual);
  const tone = good ? 'pos' : 'neg';
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('farmer')}>{whoIs(app, flow) || t('mixed')}</Line>
        <Line label={t('paddyKg')}>{f.fmt(paddy)} kg</Line>
        <Line label={t('riceKg')}>{f.fmt(rice)} kg</Line>
        <Total label={t('yield')} tone={tone}>{f.pct(pct)}</Total>
        {usual != null && <Line label={t('against')} tone={tone}>{pct >= usual ? '+' : ''}{f.fmt(pct - usual, 1)} {t('points')}</Line>}
      </Review>
      <div className="two"><Extra name="broken" label={t('broken')} flow={flow} change={change} /><Extra name="bran" label={t('bran')} flow={flow} change={change} /></div>
      <div className="two"><Extra name="husk" label={t('husk')} flow={flow} change={change} /><Extra name="head" label={t('headRice')} flow={flow} change={change} /></div>
    </>
  );
}
