'use client';

// Checking a sale: what it brings in, about how much profit, and the order it counts for.
import { useApp } from '@/lib/store';
import { num, whoIs, type StepProps } from '@/lib/flow';
import { openOrdersFor, orderLabel, orderPicked } from '@/lib/flow-check';
import { editor, Line, Review, Total } from './CheckParts';
import { FixPaid } from './FixParts';

export default function CheckSell({ flow, s, change }: StepProps) {
  const app = useApp();
  const { V, t, f, isId } = app;
  const kg = num(flow.kg), price = num(flow.price);
  const profit = flow.item === 'rice' && s.cost != null ? kg * (price - s.cost + s.terms.byp) : null;
  const orders = openOrdersFor(app, flow), edit = editor({ flow, change });
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('buyer')} edit={edit('who')}>{whoIs(app, flow)}</Line>
        <Line label={isId ? 'Barang' : 'Item'} edit={edit('who')}>{t('items')[flow.item]}</Line>
        <Line label={t('weightL')} edit={edit('kg')}>{f.fmt(kg)} kg</Line>
        <Line label={t('price')} edit={edit('price')}>{f.rp(price)} / kg</Line>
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
      <FixPaid flow={flow} change={change} />
    </>
  );
}
