'use client';

// Payments: which farmers still get money and which buyers still have to pay, the oldest first.
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import { markPaid } from '@/lib/saves';
import { Empty, Heading, SharedScreen } from '../ui/Layout';
import { Waiting, millPrefix } from '../ui/Row';
import { OwedFigures } from './OwedSummary';
import { PhotoButton, PrintButton, WaButton } from './Receipts';

const MOST_ROWS = 150;

export default function MoneyScreen() {
  const { V, t } = useApp();
  return (
    <SharedScreen title={t('moneyT')} sub={t('moneyS')}>
      {V.owed ? (
        <>
          <OwedFigures />
          <Heading>{t('toFarmers')}</Heading>
          <UnpaidList kind="buy" list={V.owed.farmers} />
          <Heading>{t('fromBuyers')}</Heading>
          <UnpaidList kind="sell" list={V.owed.buyers} />
        </>
      ) : <p className="lab">{t('noPermission')}</p>}
    </SharedScreen>
  );
}

/** Unpaid purchases ('buy') or unpaid sales ('sell'). */
function UnpaidList({ kind, list }: { kind: 'buy' | 'sell'; list: M.OwedList }) {
  const { data, t } = useApp();
  if (!list.rows.length) return <Empty>{t('allPaid')}</Empty>;
  const names = new Map((kind === 'buy' ? data.farmers : data.buyers).map((p) => [p.id, p.name]));
  const shown = list.rows.slice(0, MOST_ROWS);
  return (
    <>
      {shown.map((r) => <UnpaidRow key={r.id} kind={kind} r={r} name={names.get((kind === 'buy' ? r.farmer_id : r.buyer_id)!) || '–'} />)}
      {list.rows.length > shown.length && <Empty pad={10}>{t('hMore')(list.rows.length - shown.length)}</Empty>}
    </>
  );
}

/** One unpaid receipt: who, since when, how much, and the buttons to send, print or mark it as paid. */
function UnpaidRow({ kind, r, name }: { kind: 'buy' | 'sell'; r: M.OwedRow; name: string }) {
  const { V, t, f } = useApp();
  const mayPay = !r._pending && V.canAt(r.mill_id, kind === 'buy' ? 'payFarmer' : 'payBuyer');
  const waitsForOwner = kind === 'buy' && !V.owner && M.needsPayOk(r, V.limit);
  const table = kind === 'buy' ? 'paddy_purchases' : 'sales';
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{name}</div>
        <div className="s">
          {millPrefix(V, r.mill_id)}
          <span className="nw">{f.dateShort(M.dayKey(r.created_at))}, <span className={r.days > 14 ? 'neg' : ''}>{t('daysAgo')(r.days)}</span></span>
          <Waiting r={r} />
        </div>
      </div>
      <div className="r">{f.rp(r.payable)}<small>{f.kg(Number(r.net_kg ?? r.kg))}</small></div>
      {kind === 'buy' && <PhotoButton r={r} />}
      <WaButton kind={kind} r={r} />
      <PrintButton kind={kind} r={r} />
      {mayPay && (waitsForOwner
        ? <span className="tag">{t('payNeedsOk')}</span>
        : <button className="swap" data-pay={`${table}:${r.id}`} onClick={() => markPaid(table, r.id)}>{t('payBtn')}</button>)}
    </div>
  );
}
