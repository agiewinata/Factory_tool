'use client';

// A record that was opened from a list: everything about it, and what can be done with it: send the receipt, pay, put it right, delete.
import { useEffect, useState } from 'react';
import { closeSheet, deliverOrder, openSheet } from '@/lib/actions';
import { detailsOf, mayDo } from '@/lib/details';
import type { ReceiptRecord } from '@/lib/files';
import { findRecord, paidLine, type AnyRecord } from '@/lib/lines';
import * as M from '@/lib/model';
import { approve, closeOrder, hidePayment, hideRecord, unpay } from '@/lib/saves';
import { oldRecord } from '@/lib/months';
import { useApp, type OpenTable } from '@/lib/store';
import type { Id, Purchase, Sale } from '@/lib/types';
import { PhotoButton, PrintButton, WaButton } from '../shared/Receipts';
import Icon from '../ui/Icon';
import { Note } from '../ui/Layout';
import SheetHead from './SheetHead';

/** The record as it is now. An order also knows what was delivered. */
function useRecord(table: OpenTable, id: Id) {
  const { V, data } = useApp();
  const now = table === 'orders' ? V.orders.find((o) => o.id === id) : findRecord(data, table, id) ?? (oldRecord(id) as AnyRecord | undefined);
  const [last, setLast] = useState(now);
  if (now && now !== last) setLast(now);
  return { r: now ?? last, gone: !now }; // while the sheet closes, the deleted record is still on it
}
const SIDE = { paddy_purchases: 'buy', sales: 'sell' } as const;

export default function OpenRecord({ table, id }: { table: OpenTable; id: Id }) {
  const app = useApp(), { t } = app;
  const { r, gone } = useRecord(table, id);
  useEffect(() => { if (gone) closeSheet(); }, [gone]);
  if (!r) return null;
  const { hide, fix, why } = mayDo(app, table, r), side = SIDE[table as keyof typeof SIDE];
  return (
    <>
      <SheetHead title={t('recordT')[table]} />
      <div className="sbody" data-record={`${table}:${id}`}>
        <dl className="review">
          {detailsOf(app, table, r).map((d) => <div key={d.label} className={d.sum ? 'sum' : undefined}><dt>{d.label}</dt><dd className={d.tone}>{d.value}</dd></div>)}
        </dl>
        {r._pending && <Note>{t('pendingS')}</Note>}
        {side && <Receipt side={side} r={r as Purchase & Sale} />}
        {table === 'orders' && <OrderButtons o={r as M.OrderRow} />}
        {why && <p className="lab" data-why>{why}</p>}
        {(hide || fix) && (
          <div className="btns two">
            {fix && <button className="btn" data-fix onClick={() => openSheet(fix)}><Icon name="edit" />{t('fixBtn')}</button>}
            {hide && <button className="btn bad" data-hide={`${table}:${id}`} onClick={() => hideRecord(table, r)}><Icon name="trash" />{t(table === 'orders' ? 'cancelOrder' : 'hide')}</button>}
          </div>
        )}
      </div>
    </>
  );
}

/** For a purchase or a sale: the receipt, the photo, what was paid so far, and the button to pay the rest. */
function Receipt({ side, r }: { side: 'buy' | 'sell'; r: Purchase & Sale }) {
  const app = useApp(), { V, data, t, f } = app;
  const there = !r._pending && !r._old, may = there && V.canAt(r.mill_id, side === 'buy' ? 'payFarmer' : 'payBuyer'), boss = there && V.canAt(r.mill_id, 'hide');
  const paid = M.paymentsOf(data, r), last = paid.at(-1), needsYes = side === 'buy' && M.needsPayOk(r, V.limit, V.owner);
  const receipt = r as ReceiptRecord;
  return (
    <>
      {paid.length > 0 && V.money && (
        <div className="rows" data-paid>
          {paid.map(({ part, ...p }) => (
            <div key={part?.id ?? 'last'} className="row">
              <span className="rm"><span className="rl"><span className="rt">{t('paidPart')}</span><span className="ra">{f.rp(p.amount)}</span></span><span className="rs">{paidLine(app, p)}</span></span>
              {boss && !r.paid && part && <button className="iconbtn" data-hidepart={part.id} aria-label={t('hidePart')} onClick={() => hidePayment(part.id, f.rp(p.amount))}><Icon name="trash" /></button>}
            </div>
          ))}
        </div>
      )}
      {V.owner && !r.paid && r.pay_no_why && <button className="btn wide" data-yesafterall onClick={() => approve('pay', r.id)}>{t('okPayYes')}</button>}
      {may && !r.paid && (needsYes ? !V.owner && <Note tone="warn" icon="approvals">{t(r.pay_no_why ? 'paySaidNo' : 'payNeedsOk')}</Note>
        : <button className="btn k wide" data-pay={r.id} onClick={() => openSheet({ kind: 'pay', side, ids: [r.id] })}><Icon name="payments" />{t(side === 'buy' ? 'payFarmer' : 'getPaid')}</button>)}
      <div className="btns two" data-receipt><WaButton kind={side} r={receipt} /><PrintButton kind={side} r={receipt} /><PhotoButton r={r} /></div>
      {r.paid && boss && <button className="link" data-unpay onClick={() => unpay(side, r.id)}>{paid.length > 1 ? t('unpayLast')(f.rp(last!.amount)) : t('unpayBtn')}</button>}
    </>
  );
}

function OrderButtons({ o }: { o: M.OrderRow }) {
  const { V, t } = useApp();
  if (o.done || o._pending) return null;
  return (
    <div className="stack">
      {V.canAt(o.mill_id, 'sell') && <button className="btn k wide" data-deliver onClick={() => deliverOrder(o)}><Icon name="truck" />{t('deliverBtn')}</button>}
      {V.canAt(o.mill_id, 'ordersAdd') && <button className="btn wide" data-closeorder={o.id} onClick={() => closeOrder(o)}><Icon name="ok" />{t('closeOrder')}</button>}
    </div>
  );
}
