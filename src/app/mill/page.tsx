'use client';

// One mill (/mill?id=...): its numbers of today, the money per kilo, stock, machines, quality and purchases.
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { MachinesOf, MillToday, MoneyPerKg, Quality } from '@/components/shared/MillParts';
import { MillState } from '@/components/shared/MillState';
import { RecordRow } from '@/components/shared/Records';
import StockList from '@/components/shared/StockList';
import { Empty, Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink, { SeeAll } from '@/components/ui/PageLink';
import { pickCalcMill } from '@/lib/actions';
import { set, useApp } from '@/lib/store';

export default function MillPage() {
  const { S, V, t, f } = useApp();
  const id = useSearchParams().get('id'), s = V.snapOf(id) ?? V.snapOf(S.mill);
  // A record that is added from here is for this mill.
  useEffect(() => { if (s) set({ mill: s.id }); }, [s?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  const buys = V.canAt(s.id, 'buy') || V.canAt(s.id, 'money');
  return (
    <Page name="mill" title={s.name} sub={<><MillState s={s} />, {t('capOf')(f.fmt(s.cap, 0))}</>}>
      <MillToday s={s} />
      <MoneyPerKg s={s} />
      {V.canAt(s.id, 'money') && <PageLink to="margin" className="link" data-cmset={s.id} onClick={() => pickCalcMill(s.id)}>{t('pages').margin[0]}</PageLink>}
      {V.canAt(s.id, 'stock') && <Section title={t('stock')} action={<SeeAll to="stock">{V.canAt(s.id, 'adjust') ? t('countStock') : t('pages').stock[0]}</SeeAll>}><StockList s={s} /></Section>}
      <MachinesOf s={s} />
      <Quality s={s} />
      {buys && <Section title={t('buysToday')}>{s.buysToday.length ? <Rows>{s.buysToday.map((r) => <RecordRow key={r.id} table="paddy_purchases" r={r} today />)}</Rows> : <Empty>{t('buysNone')}</Empty>}</Section>}
    </Page>
  );
}
