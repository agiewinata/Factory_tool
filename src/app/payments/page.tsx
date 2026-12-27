'use client';

// Who still gets money and who still has to pay, per person, the longest waiting first. A tap on someone shows all their receipts.
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Empty, Lead, Rows, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';

export default function PaymentsPage() {
  const { V, data, t, f } = useApp();
  const [side, setSide] = useState<'buy' | 'sell'>(useSearchParams().get('side') === 'sell' ? 'sell' : 'buy');
  if (!V.owed) return null;
  const list = side === 'buy' ? V.owed.farmers : V.owed.buyers;
  const names = new Map((side === 'buy' ? data.farmers : data.buyers).map((p) => [p.id, p.name]));
  return (
    <Page name="payments">
      <Tabs even attr="side" value={side} onPick={setSide} items={[['buy', t('toFarmers')], ['sell', t('fromBuyers')]]} />
      <Lead label={t('stillOpen')} value={f.jt(list.total)} note={t('nRec')(list.rows.length)} />
      {list.rows.length ? (
        <Rows>
          {M.owedPeople(list).map((p) => (
            <Row
              key={p.id} title={names.get(p.id) || '–'} amount={f.rp(p.total)} to={side === 'buy' ? 'farmer' : 'buyer'} query={`?id=${p.id}`} data={{ 'data-owes': p.id }}
              parts={[t('nRec')(p.count), { text: t('oldest')(p.days), tone: p.days > 14 ? 'neg' : '' }]}
            />
          ))}
        </Rows>
      ) : <Empty>{t('allPaid')}</Empty>}
    </Page>
  );
}
