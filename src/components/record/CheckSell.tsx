'use client';

// Checking a sale: what it brings in, about how much profit, and the order it counts for.
import { useApp } from '@/lib/store';
import { num, openOrdersFor, orderLabel, orderPicked, whoIs, type StepProps } from '@/lib/flow';
import { Line, Review, Total } from './CheckParts';

export default function CheckSell({ flow, s, change }: StepProps) {
  const app = useApp();
  const { V, t, f, isId } = app;
  const kg = num(flow.kg), price = num(flow.price);
  const profit = flow.item === 'rice' && s.cost != null ? kg * (price - s.cost + s.terms.byp) : null;
  const orders = openOrdersFor(app, flow);
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('buyer')}>{whoIs(app, flow)}</Line>
        <Line label={isId ? 'Barang' : 'Item'}>{t('items')[flow.item]}</Line>
        <Line label={t('weightL')}>{f.fmt(kg)} kg</Line>
        <Line label={t('price')}>{f.rp(price)} / kg</Line>
        <Total label={t('total')}>{f.rp(kg * price)}</Total>
        {profit != null && V.canAt(s.id, 'money') && <Line label={t('estP')} tone={profit >= 0 ? 'pos' : 'neg'}>{f.jt(profit)}</Line>}
      </Review>
      {orders.length > 0 && (
        <label className="fld sm">
          <span>{t('forOrder')}</span>
          <select data-forder value={orderPicked(flow, orders)} onChange={(e) => change({ order: e.target.value })}>
            <option value="">{t('noOrder')}</option>
            {orders.map((o) => <option key={o.id} value={o.id}>{orderLabel(app, o)}</option>)}
          </select>
        </label>
      )}
    </>
  );
}
