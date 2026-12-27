'use client';

// The cash box: the last count of each mill and whether it was right, and all counts before it.
import { RecordList } from '@/components/shared/Records';
import { Empty, Facts, Hint, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm } from '@/lib/actions';
import { cashState } from '@/lib/lines';
import { useApp } from '@/lib/store';

export default function CashPage() {
  const app = useApp(), { V, t, f } = app;
  // The newest count of each mill (V.cash has the newest first).
  const last = V.mills.map((m) => ({ mill: m, c: V.cash.find((x) => x.mill_id === m.id) })).filter((x) => x.c);
  return (
    <Page name="cash" actions={V.millsWhere('cashCount').length > 0 && <button className="btn k" data-form-open="cash" onClick={() => openForm('cash')}>{t('addKinds').cash[0]}</button>}>
      {last.map(({ mill, c }) => {
        const [text, tone] = cashState(app, c!);
        return <Facts key={mill.id} rows={[{ label: V.mills.length > 1 ? mill.name : t('cashLast'), value: f.rp(Number(c!.counted_rp)), note: f.when(c!.created_at) }, { label: t('cashDiffL'), value: text, tone }]} />;
      })}
      <Hint>{t('cashHow')}</Hint>
      <Section title={t('cashAll')}>{V.cash.length ? <RecordList table="cash_counts" rows={V.cash} /> : <Empty>{t('cashNone')}</Empty>}</Section>
    </Page>
  );
}
