'use client';

// Checking a purchase of paddy: what it costs, what is kept back for the farmer's advance, and the scale photo.
import { useApp } from '@/lib/store';
import { whoIs, type StepProps } from '@/lib/flow';
import { buySums } from '@/lib/flow-check';
import { editor, Extra, Line, Review, Total } from './CheckParts';
import { FixPaid } from './FixParts';
import PhotoPick from './PhotoPick';

export default function CheckBuy({ flow, s, change }: StepProps) {
  const app = useApp();
  const { t, f, isId } = app;
  const { weight, deduction, price, total, left, take } = buySums(app, flow);
  const edit = editor({ flow, change });
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('farmer')} edit={edit('who')}>{whoIs(app, flow)}</Line>
        <Line label={t('weightL')} edit={edit('kg')}>{f.fmt(weight, weight % 1 ? 1 : 0)} kg{flow.reading && <small className="lab"> {t('weighedScale')}</small>}</Line>
        {deduction !== 0 && <Line label={t('deduction')}>−{f.fmt(deduction)} kg</Line>}
        <Line label={isId ? 'Kadar air' : 'Moisture'} edit={edit('moisture')}>{flow.moisture}%</Line>
        <Line label={t('price')} edit={edit('price')}>{f.rp(price)} / kg</Line>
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
      <FixPaid flow={flow} change={change} />
      <PhotoPick photo={flow.photo} photoBusy={flow.photoBusy} change={change} needed={!!s.mill.need_photo} />
    </>
  );
}
