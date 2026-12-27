'use client';

// Checking a purchase of paddy: what it costs, what is kept back for the farmer's advance, and the scale photo.
import { useApp } from '@/lib/store';
import { buySums, whoIs, type StepProps } from '@/lib/flow';
import { Extra, Line, Review, Total } from './CheckParts';
import PhotoPick from './PhotoPick';

export default function CheckBuy({ flow, s, change }: StepProps) {
  const app = useApp();
  const { t, f, isId } = app;
  const { weight, deduction, price, total, left, take } = buySums(app, flow);
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('farmer')}>{whoIs(app, flow)}</Line>
        <Line label={t('weightL')}>{f.fmt(weight)} kg</Line>
        {deduction !== 0 && <Line label={t('deduction')}>−{f.fmt(deduction)} kg</Line>}
        <Line label={isId ? 'Kadar air' : 'Moisture'}>{flow.moisture}%</Line>
        <Line label={t('price')}>{f.rp(price)} / kg</Line>
        <Total label={t('total')}>{f.rp(total)}</Total>
        {left > 0 && (
          <>
            <Line label={t('advLeftL')}>{f.rp(left)}</Line>
            <Line label={t('advTake')}>−{f.rp(take)}</Line>
            <Total label={t('toPay')}>{f.rp(total - take)}</Total>
          </>
        )}
      </Review>
      <Extra name="deduction" label={t('deduction')} flow={flow} change={change} />
      {left > 0 && (
        <label className="fld sm">
          <span>{t('advTake')} (Rp)</span>
          <input data-extra="advance" value={flow.advance ?? String(take)} onChange={(e) => change({ advance: e.target.value.replace(',', '.') })} inputMode="numeric" autoComplete="off" />
        </label>
      )}
      <PhotoPick flow={flow} change={change} needed={!!s.mill.need_photo} />
    </>
  );
}
