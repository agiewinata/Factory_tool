'use client';

// Buyers: what each one still owes, who is late, and their limit. /buyers?id=... is one buyer.
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import BuyerPage from '@/components/work/BuyerPage';
import OldBillForm from '@/components/work/OldBillForm';
import TwoFigures from '@/components/shared/TwoFigures';
import Icon from '@/components/ui/Icon';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { Waiting } from '@/components/ui/Row';
import type { BuyerRow } from '@/lib/model';
import { useApp } from '@/lib/store';

const MOST_ROWS = 100;

export default function BuyersPage() {
  const { V } = useApp(), id = useSearchParams().get('id'), buyer = V.buyers.find((b) => b.id === id);
  return buyer ? <BuyerPage key={buyer.id} b={buyer} /> : <AllBuyers />;
}

function AllBuyers() {
  const { V, t, f } = useApp(), [typed, setTyped] = useState('');
  const rows = V.buyers, words = typed.trim().toLowerCase(), found = words ? rows.filter((b) => `${b.name} ${b.phone ?? ''}`.toLowerCase().includes(words)) : rows;
  const sum = (key: 'owes' | 'lateRp') => rows.reduce((a, b) => a + b[key], 0), late = rows.filter((b) => b.lateRp > 0).length;
  return (
    <Page name="buyers">
      <TwoFigures figures={[
        { label: t('owesNow'), value: f.jt(sum('owes')), note: t('owesN')(rows.filter((b) => b.owes > 0).length) },
        { label: t('lateNow'), value: f.jt(sum('lateRp')), color: late ? 'neg' : '', note: t('lateN')(late) },
      ]} />
      {rows.length > 8 && <label className="fld" style={{ marginTop: 16 }}><span>{t('buyerFind')}</span><input type="search" data-find value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>}
      <Heading>{t('buyersT')}</Heading>
      {found.slice(0, MOST_ROWS).map((b) => <BuyerLine key={b.id} b={b} />)}
      {!found.length && <Empty>{t('buyersNone')}</Empty>}
      {V.canSee('credit') && <><Heading>{t('oldBillAdd')}</Heading><OldBillForm /></>}
    </Page>
  );
}

function BuyerLine({ b }: { b: BuyerRow }) {
  const { t, f } = useApp();
  return (
    <PageLink to="buyers" query={`?id=${b.id}`} className="row" data-buyer={b.id}>
      <div className="main">
        <div className="t">{b.name}</div>
        <div className="s">
          {b.lateRp > 0 ? <span className="neg">{t('lateBy')(b.lateDays)}</span> : <span>{b.owes ? t('daysAgo')(b.oldest) : t('paidUp')}</span>}
          {b.over && <span className="wrn">· {t('overLimit')}</span>}{b.owes > 0 && b.remindedDays != null && <span>· {t('remindedAgo')(b.remindedDays)}</span>}<Waiting r={b} />
        </div>
      </div>
      <div className="r">{b.owes ? f.jt(b.owes) : '–'}{b.limit_rp != null && <small>{t('of')} {f.jt(Number(b.limit_rp))}</small>}</div>
      <Icon name="chev" className="ico chev" />
    </PageLink>
  );
}
