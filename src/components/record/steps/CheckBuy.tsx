'use client';

// Checking a purchase of paddy: what it costs, what is kept back for the farmer's advance, and the scale photo.
import { whoIs, type StepProps } from '@/lib/flow';
import { buySums } from '@/lib/flow-check';
import { useApp } from '@/lib/store';
import { MoneyBox } from '../../ui/Money';
import { editors, Extra, Line, PaidNow, Review } from './CheckParts';
import PhotoPick from './PhotoPick';

export default function CheckBuy({ flow, s, change }: StepProps) {
  const app = useApp(), { V, t, f } = app;
  const { weight, deduction, price, total, left, take } = buySums(app, flow);
  const edit = editors({ flow, change });
  return (
    <>
      <Review>
        {V.snaps.length > 1 && <Line label={t('millL')}>{s.name}</Line>}
        <Line label={t('farmer')} edit={edit.who}>{whoIs(app, flow)}</Line>
        <Line label={t('weightL')} edit={edit.to('kg')}>{f.fmt(weight)} kg</Line>
        {deduction !== 0 && <Line label={t('deductionL')}>−{f.fmt(deduction)} kg</Line>}
        <Line label={t('moistL')} edit={edit.to('moisture')}>{flow.moisture}%</Line>
        <Line label={t('priceL')} edit={edit.to('price')}>{f.rp(price)}</Line>
        <Line label={t('total')} sum>{f.rp(total)}</Line>
        {take > 0 && <><Line label={t('advTake')}>−{f.rp(take)}</Line><Line label={t('toPay')} sum>{f.rp(total - take)}</Line></>}
      </Review>
      <Extra name="deduction" label={t('deduction')} wrong={deduction >= weight && t('deductionBad')} flow={flow} change={change} />
      {left > 0 && (
        <label className="fld">
          <span>{t('advTakeL')}</span>
          <MoneyBox data-extra="advance" digits={flow.advance ?? String(take)} onDigits={(advance) => change({ advance: advance || '0' })} />
          <small>{t('advLeftOf')(f.rp(left))}</small>
        </label>
      )}
      <PaidNow flow={flow} change={change} />
      <PhotoPick flow={flow} change={change} needed={!!s.mill.need_photo} />
    </>
  );
}
