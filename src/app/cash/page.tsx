'use client';

// The cash box: what should be in it now (only the owner sees that, so whoever counts really counts), the last count, and all counts before it.
import { RecordList } from '@/components/shared/Records';
import { Empty, Facts, Hint, Lead, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm } from '@/lib/actions';
import { cashPartRows } from '@/lib/details';
import { cashState } from '@/lib/lines';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import type { CashPart, Mill } from '@/lib/types';

export default function CashPage() {
  const { V, t } = useApp();
  return (
    <Page name="cash" actions={V.millsWhere('cashCount').length > 0 && <button className="btn k" data-form-open="cash" onClick={() => openForm('cash')}>{t('addKinds').cash[0]}</button>}>
      {V.mills.map((m) => (V.mills.length > 1 ? <Section key={m.id} title={m.name}><Box mill={m} /></Section> : <Box key={m.id} mill={m} />))}
      <Hint>{t('cashHow')}</Hint>
      <Section title={t('cashAll')}>{V.cash.length ? <RecordList table="cash_counts" rows={V.cash} /> : <Empty>{t('cashNone')}</Empty>}</Section>
    </Page>
  );
}

/** The box of one mill. */
function Box({ mill }: { mill: Mill }) {
  const app = useApp(), { V, data, t, f } = app;
  const last = V.cash.find((c) => c.mill_id === mill.id); // the newest first
  if (!last) return V.mills.length > 1 && <Empty>{t('cashNone')}</Empty>;
  const count = `${f.when(last.created_at)}, ${cashState(app, last)[0]}`, now = V.owner && M.cashSince(data, mill.id, '9');
  if (!now) return <Lead label={t('cashLast')} value={f.rp(Number(last.counted_rp))} note={count} />;
  return (
    <>
      <Lead id="cash-now" label={t('cashNow')} value={f.rp(now.expected)} tone={now.expected < 0 ? 'neg' : ''} note={t('cashLastWas')(f.rp(Number(last.counted_rp)), count)} />
      <Moved parts={now.parts} />
    </>
  );
}
/** What came in and went out since the last count, or nothing when nothing did. */
function Moved({ parts }: { parts: Record<CashPart, number> }) {
  const rows = cashPartRows(useApp(), parts).filter((x) => x.key === 'opening' || parts[x.key]);
  return rows.length > 1 && <Facts rows={rows} />;
}
