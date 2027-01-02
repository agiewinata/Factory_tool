'use client';

// Payments: which farmers still get money and which buyers still have to pay, the oldest first.
import { Fragment, useState } from 'react';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import { markPaid } from '@/lib/saves';
import { payOldBill } from '@/lib/saves-credit';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import type { How, Id } from '@/lib/types';
import { Waiting } from '@/components/ui/Row';
import { OwedFigures } from '@/components/shared/OwedSummary';
import { PhotoButton } from '@/components/shared/PhotoButton';
import { PrintButton, WaButton } from '@/components/shared/Receipts';

const MOST_ROWS = 150;
type Kind = 'buy' | 'sell';
const TABLES = { buy: 'paddy_purchases', sell: 'sales' } as const;

export default function PaymentsPage() {
  const { V, t } = useApp();
  if (!V.owed) return null;
  return (
    <Page name="payments">
      <OwedFigures />
      <Heading>{t('toFarmers')}</Heading>
      <UnpaidList kind="buy" list={V.owed.farmers} />
      <Heading>{t('fromBuyers')}</Heading>
      <UnpaidList kind="sell" list={V.owed.buyers} />
    </Page>
  );
}

/** Unpaid purchases ('buy') or unpaid sales ('sell'). */
function UnpaidList({ kind, list }: { kind: Kind; list: M.OwedList }) {
  const { data, t } = useApp();
  const [paying, setPaying] = useState<Id | null>(null);
  if (!list.rows.length) return <Empty>{t('allPaid')}</Empty>;
  const names = new Map((kind === 'buy' ? data.farmers : data.buyers).map((p) => [p.id, p.name]));
  const shown = list.rows.slice(0, MOST_ROWS);
  return (
    <>
      {shown.map((r) => (
        <Fragment key={r.id}>
          <UnpaidRow kind={kind} r={r} name={names.get((kind === 'buy' ? r.farmer_id : r.buyer_id)!) || '–'} paying={paying === r.id} onPay={() => setPaying(r.id)} />
          {paying === r.id && <PaidHow pay={(how) => (r.old ? payOldBill(r.id, how) : markPaid(TABLES[kind], r.id, how))} onClose={() => setPaying(null)} />}
        </Fragment>
      ))}
      {list.rows.length > shown.length && <Empty pad={10}>{t('hMore')(list.rows.length - shown.length)}</Empty>}
    </>
  );
}

/** One unpaid receipt: who, since when, how much, and the buttons to send, print or mark it as paid. */
function UnpaidRow({ kind, r, name, paying, onPay }: { kind: Kind; r: M.OwedRow; name: string; paying: boolean; onPay: () => void }) {
  const { V, t, f } = useApp();
  const mayPay = !r._pending && V.canSee(kind === 'buy' ? 'payFarmer' : 'payBuyer');
  const late = r.due_on ? M.daysBetween(String(r.due_on).slice(0, 10), V.day) : 0;
  const waitsForOwner = kind === 'buy' && !V.owner && M.needsPayOk(r, V.limit);
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{name}</div>
        <div className="s">
          <span className="nw">{f.dateShort(M.dayKey(r.created_at))}, <span className={r.days > 14 ? 'neg' : ''}>{t('daysAgo')(r.days)}</span></span>{late > 0 && <span className="neg">· {t('lateBy')(late)}</span>}
          <Waiting r={r} />
        </div>
      </div>
      <div className="r">{f.rp(r.payable)}<small>{r.old ? t('oldBill') : f.kg(Number(r.net_kg ?? r.kg))}</small></div>
      {!r.old && <>{kind === 'buy' && <PhotoButton r={r} />}<WaButton kind={kind} r={r} /><PrintButton kind={kind} r={r} /></>}
      {mayPay && !paying && (waitsForOwner
        ? <span className="tag">{t('payNeedsOk')}</span>
        : <button className="swap" data-pay={`${r.old ? 'debts' : TABLES[kind]}:${r.id}`} onClick={onPay}>{t('payBtn')}</button>)}
    </div>
  );
}

/** Under the receipt that is paid: in cash, or by transfer? One tap, and it is marked as paid. */
function PaidHow({ pay, onClose }: { pay: (how: How) => void; onClose: () => void }) {
  const { t } = useApp();
  return (
    <div className="payhow" role="group" aria-label={t('payHow')}>
      <span>{t('payHow')}</span>
      {(['cash', 'transfer'] as const).map((how, i) => <button key={how} className="pill o" data-how={how} autoFocus={!i} onClick={() => pay(how)}>{t('hows')[how]}</button>)}
      <button className="swap" onClick={onClose}>{t('cancel')}</button>
    </div>
  );
}
