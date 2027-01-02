'use client';

// Checking a sale: what it brings in, about how much profit, and the order it counts for.
import { useApp } from '@/lib/store';
import { num, whoIs, type StepProps } from '@/lib/flow';
import { creditOf, openOrdersFor, orderLabel, orderPicked } from '@/lib/flow-check';
import { sheetRows } from '@/lib/model';
import { editor, Line, Review, Total } from './CheckParts';
import { FixPaid } from './FixParts';

const MOST_SHEETS = 30;
export default function CheckSell({ flow, s, change }: StepProps) {
  const app = useApp();
  const { V, data, t, f, isId } = app;
  const kg = num(flow.kg), price = num(flow.price);
  const profit = flow.item === 'rice' && s.cost != null ? kg * (price - s.cost + s.terms.byp) : null;
  const orders = openOrdersFor(app, flow), edit = editor({ flow, change });
  const credit = creditOf(app, flow), sheets = flow.item === 'rice' ? sheetRows(data).filter((x) => !x._pending).slice(0, MOST_SHEETS) : [];
  return (
    <>
      <Review mill={s.name}>
        <Line label={t('buyer')} edit={edit('who')}>{whoIs(app, flow)}</Line>
        <Line label={isId ? 'Barang' : 'Item'} edit={edit('who')}>{t('items')[flow.item]}</Line>
        <Line label={t('weightL')} edit={edit('kg')}>{f.fmt(kg)} kg</Line>
        <Line label={t('price')} edit={edit('price')}>{f.rp(price)} / kg</Line>
        <Total label={t('total')}>{f.rp(kg * price)}</Total>
        {profit != null && V.canSee('money') && <Line label={t('estP')} tone={profit >= 0 ? 'pos' : 'neg'}>{f.jt(profit)}</Line>}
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
      {sheets.length > 0 && (
        <label className="fld sm">
          <span>{t('qSheetFor')}</span>
          <select data-forsheet value={flow.sheet} onChange={(e) => change({ sheet: e.target.value })}>
            <option value="">{t('qNoSheet')}</option>
            {sheets.map((x) => <option key={x.id} value={x.id}>{x.code} · {t('gradesShort')[x.grade ?? 'none']} · {f.kilos(x.riceKg)}</option>)}
          </select>
        </label>
      )}
      {credit.over && <div className="row odd" role="alert" data-overlimit><span className="dot" /><div className="main"><div className="t">{t('overAsk')({ owes: f.rp(credit.owes), limit: f.rp(credit.limit!) })}</div><div className="s">{t(V.canSee('credit') ? 'overOwner' : 'overStaff')}</div></div></div>}
      <FixPaid flow={flow} change={change} />
    </>
  );
}
