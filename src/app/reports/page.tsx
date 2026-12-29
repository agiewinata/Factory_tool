'use client';

// Reports: staff write to the owner what happened, with a photo when that helps. The owner answers or marks it as done, and the writer sees that.
import { useState } from 'react';
import PhotoPick from '@/components/record/PhotoPick';
import NoticeRow from '@/components/shared/NoticeRow';
import { Pick, SaveForm, TextArea, Tick } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { TOPICS } from '@/lib/model';
import { writeNotice } from '@/lib/saves-desk';
import { useApp } from '@/lib/store';

const MOST_DONE = 30;

export default function ReportsPage() {
  const { V, t } = useApp();
  const open = V.reports.filter((r) => !r.done_at), done = V.reports.filter((r) => r.done_at).slice(0, MOST_DONE);
  const form = V.canSee('write') && <><Heading>{t('reportNew')}</Heading><ReportForm /></>;
  return (
    <Page name="reports" sub={V.owner ? t('reportsOwner') : undefined}>
      {/* The owner comes to read, the others to write. */}
      {!V.owner && form}
      <Heading>{t('reportsOpen')}</Heading>
      {open.map((r) => <NoticeRow key={r.id} r={r} />)}
      {!open.length && <Empty>{t('reportsNone')}</Empty>}
      {done.length > 0 && <><Heading>{t('noticesDone')}</Heading>{done.map((r) => <NoticeRow key={r.id} r={r} />)}</>}
      {V.owner && form}
    </Page>
  );
}

function ReportForm() {
  const { t } = useApp();
  const [photo, setPhoto] = useState({ photo: '', photoBusy: false, err: '' });
  const save = async (v: Record<string, string>) => {
    const how = await writeNotice('report', v, photo.photo);
    setPhoto({ photo: '', photoBusy: false, err: '' });
    return how;
  };
  return (
    <SaveForm name="report" plain onSave={save}>
      <Pick name="topic" label={t('reportTopic')} options={TOPICS.map((k) => [k, t('topics')[k]] as const)} />
      <TextArea name="body" label={t('reportWhat')} />
      <PhotoPick {...photo} label={t('photoL')} change={(patch) => setPhoto((old) => ({ ...old, ...patch }))} />
      {photo.err && <p className="ferr" role="alert">{photo.err}</p>}
      <Tick name="urgent" label={t('urgentL')} />
      <p className="lab" style={{ marginBottom: 12 }}>{t('reportHint')}</p>
      <button className="pill k" type="submit" disabled={photo.photoBusy}>{t('reportSend')}</button>
    </SaveForm>
  );
}
