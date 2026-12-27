'use client';

// Checking a sale: what it brings in, about how much profit, and the order it counts for.
import { num, whoIs, type StepProps } from '@/lib/flow';
import { openOrdersFor, orderLabel, orderPicked } from '@/lib/flow-check';
import { toneOf } from '@/lib/lines';
import { useApp } from '@/lib/store';
import { editors, Line, PaidNow, Review } from './CheckParts';

export default function CheckSell({ flow, s, change }: StepProps) {
  const app = useApp(), { V, t, f } = app;
  const kg = num(flow.kg), price = num(flow.price);
  const above = flow.item === 'rice' && s.cost != null ? kg * (price - s.cost + s.terms.byp) : null; // compared with what this rice cost to make
  const orders = openOrdersFor(app, flow), edit = editors({ flow, change });
  return (
    <>
      <Review>
        {V.snaps.length > 1 && <Line label={t('millL')}>{s.name}</Line>}
        <Line label={t('buyer')} edit={edit.who}>{whoIs(app, flow)}</Line>
        <Line label={t('itemL')} edit={edit.who}>{t('items')[flow.item]}</Line>
        <Line label={t('weightL')} edit={edit.to('kg')}>{f.fmt(kg)} kg</Line>
        <Line label={t('priceL')} edit={edit.to('price')}>{f.rp(price)}</Line>
        <Line label={t('total')} sum>{f.rp(kg * price)}</Line>
        {above != null && V.canAt(s.id, 'money') && <Line label={t(above < 0 ? 'underCost' : 'overCost')} tone={toneOf(above)}>{f.jt(Math.abs(above))}</Line>}
      </Review>
      {orders.length > 0 && (
        <label className="fld">
          <span>{t('forOrder')}</span>
          <select data-forder value={orderPicked(flow, orders)} onChange={(e) => change({ order: e.target.value })}>
            <option value="">{t('noOrder')}</option>
            {orders.map((o) => <option key={o.id} value={o.id}>{orderLabel(app, o)}</option>)}
          </select>
        </label>
      )}
      <PaidNow flow={flow} change={change} />
    </>
  );
}
