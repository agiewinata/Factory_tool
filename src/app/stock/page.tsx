'use client';

// What is in the warehouse of each mill, the button to count it, and the counts that were done.
import { RecordList } from '@/components/shared/Records';
import StockList from '@/components/shared/StockList';
import { Empty, Hint, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function StockPage() {
  const { V, data, t } = useApp();
  const may = V.millsWhere('adjust').length > 0;
  const counts = data.adj.filter((r) => !r.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (
    <Page name="stock" actions={may && <button className="btn k" data-form-open="stock" onClick={() => openForm('stock')}>{t('countStock')}</button>}>
      {V.snaps.map((s) => (V.snaps.length > 1 ? <Section key={s.id} title={s.name}><StockList s={s} /></Section> : <StockList key={s.id} s={s} big />))}
      <Hint>{t('stockHow')}</Hint>
      <Section title={t('stockCounts')}>{counts.length ? <RecordList table="stock_adjustments" rows={counts} /> : <Empty>{t('stockCountsNone')}</Empty>}</Section>
    </Page>
  );
}
