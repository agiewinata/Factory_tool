'use client';

// A warning or a report that somebody wrote: what, who and when, the photo, the owner's answer, and the buttons to finish it.
import { useState } from 'react';
import type { NoticeRow as Row } from '@/lib/model';
import { answerReport, finishNotice } from '@/lib/saves-desk';
import { useApp } from '@/lib/store';
import { SaveForm, TextArea } from '../ui/Form';
import { HideButton, Waiting } from '../ui/Row';
import { ReportPhoto } from './PhotoButton';

export default function NoticeRow({ r }: { r: Row }) {
  const { S, V, t, f } = useApp();
  const [answering, setAnswering] = useState(false);
  const report = r.kind === 'report', open = !r.done_at && !r._pending, mine = r.created_by === S.user?.id;
  const mayFinish = open && (report ? V.owner : V.canSee('write'));
  const mayHide = !r._pending && (mine || V.owner || (!report && V.canSee('hide')));
  return (
    <div className="row" style={{ alignItems: 'flex-start' }} data-notice={r.id}>
      <span className="dot" style={{ marginTop: 9, color: r.done_at ? 'var(--ink3)' : r.urgent || r.late ? 'var(--bad)' : 'var(--warn)' }} />
      <div className="main">
        <div className="t words">{r.body}</div>
        <div className="s">
          {report && <span>{t('topics')[r.topic]} ·</span>}<span className="nw">{r.author}, {f.when(r.created_at)}</span>
          {r.urgent && !r.done_at && <span className="neg">· {t('urgentW')}</span>}
          {r.due_on && !r.done_at && <span className={r.late ? 'neg' : 'wrn'}>· {t('dueL')(f.dateShort(r.due_on.slice(0, 10)), r.daysLeft!)}</span>}
          {r.done_at && <span className="pos">· {t('doneBy')(r.done_by ?? '', f.when(r.done_at))}</span>}
          <Waiting r={r} />
        </div>
        {r.reply && <div className="answer-of words"><small>{t('answerOf')}{r.replied_at ? `, ${f.when(r.replied_at)}` : ''}</small>{r.reply}</div>}
        {mayFinish && !answering && (
          <div className="acts" style={{ display: 'flex', gap: 18, marginTop: 6 }}>
            {report && <button className="swap" style={{ color: 'var(--ink)' }} data-answer={r.id} onClick={() => setAnswering(true)}>{t(r.reply ? 'answerAgain' : 'answer')}</button>}
            <button className="swap" data-finish={r.id} onClick={() => finishNotice(r.id)}>{t('done')}</button>
          </div>
        )}
        {answering && (
          <SaveForm name="answer" plain style={{ marginTop: 12 }} onSave={async (v) => { await answerReport(r.id, v); setAnswering(false); }}>
            <TextArea name="reply" label={t('answer')} value={r.reply} autoFocus />
            <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
              <button className="pill k sm" type="submit">{t('answerSend')}</button>
              <button className="swap" type="button" onClick={() => setAnswering(false)}>{t('cancel')}</button>
            </div>
          </SaveForm>
        )}
      </div>
      <ReportPhoto r={r} photo={r.photo} />
      {mayHide && <HideButton table="notices" id={r.id} />}
    </div>
  );
}
