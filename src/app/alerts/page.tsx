'use client';

// Everything that needs a look, the most urgent on top, and the form to write a warning yourself: everyone at this mill sees it.
import AlertList from '@/components/shared/AlertList';
import NoticeRow from '@/components/shared/NoticeRow';
import { Field, SaveForm, TextArea, Tick } from '@/components/ui/Form';
import { Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { addDays } from '@/lib/model';
import { today } from '@/lib/saves';
import { writeNotice } from '@/lib/saves-desk';
import { useApp } from '@/lib/store';

const MOST_DONE = 10;

export default function AlertsPage() {
  const { S, V, t } = useApp();
  const done = V.warnings.filter((r) => r.done_at).slice(0, MOST_DONE);
  return (
    <Page name="alerts">
      {S.mode === 'phone' ? <AlertList /> : <div className="alist" style={{ borderTop: '1px solid var(--ink)' }}><AlertList /></div>}
      {V.canSee('write') && (
        <>
          <Heading>{t('warnNew')}</Heading>
          <SaveForm name="warning" plain onSave={(v) => writeNotice('alert', v)}>
            <TextArea name="body" label={t('warnWhat')} />
            <Field name="due_on" label={t('warnDue')} type="date" min={today()} max={addDays(today(), 730)} />
            <Tick name="urgent" label={t('urgentL')} />
            <p className="lab" style={{ marginBottom: 12 }}>{t('warnHint')}</p>
            <button className="pill k" type="submit">{t('warnSave')}</button>
          </SaveForm>
        </>
      )}
      {done.length > 0 && <><Heading>{t('noticesDone')}</Heading>{done.map((r) => <NoticeRow key={r.id} r={r} />)}</>}
    </Page>
  );
}
