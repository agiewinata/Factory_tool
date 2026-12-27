'use client';

// Advances to farmers (kasbon): who still owes how much, and everything that was lent and paid back.
import { RecordList } from '@/components/shared/Records';
import { Empty, Hint, Lead, Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function AdvancesPage() {
  const { V, data, t, f } = useApp();
  const owing = [...V.advLeft.entries()].filter(([, v]) => v.left > 0).sort((a, b) => b[1].left - a[1].left);
  const total = owing.reduce((sum, [, v]) => sum + v.left, 0);
  const latest = (data.advances || []).filter((r) => !r.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (
    <Page name="advances" actions={V.canSee('advancesAdd') && <button className="btn k" data-form-open="advance" onClick={() => openForm('advance')}>{t('addKinds').advance[0]}</button>}>
      {total > 0 && <Lead label={t('advTotal')} value={f.rp(total)} note={t('advN')(owing.length)} />}
      {owing.length ? (
        <Rows>
          {owing.map(([id, v]) => <Row key={id} title={V.farmerName(id)} amount={f.rp(v.left)} parts={[v.lastGiven && t('advLast')(f.dateShort(v.lastGiven))]} to="farmer" query={`?id=${id}`} data={{ 'data-owing': id }} />)}
        </Rows>
      ) : <Empty>{t('advNone')}</Empty>}
      <Hint>{t('advHow')}</Hint>
      {latest.length > 0 && <Section title={t('advHist')}><RecordList table="advances" rows={latest} /></Section>}
    </Page>
  );
}
