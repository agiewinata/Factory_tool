'use client';

// Who corrected, deleted, paid, approved or changed something: in the last 30 days, or in a month that is picked.
import { useState } from 'react';
import { MonthPick, OldMonth } from '@/components/shared/MonthPick';
import { Empty, Hint, Rows, Section } from '@/components/ui/Layout';
import { Pick } from '@/components/ui/Form';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import { changeLine } from '@/lib/changes';
import * as M from '@/lib/model';
import { useMonth } from '@/lib/months';
import { set, useApp } from '@/lib/store';
import type { Activity } from '@/lib/types';

const MOST = 300;

export default function ChangesPage() {
  const { data, t } = useApp();
  const [month, setMonth] = useState('');
  const old = useMonth('activity', month);
  return (
    <Page name="changes">
      <MonthPick value={month} onPick={setMonth} usual={t('exp30L')} label={t('periodL')} />
      {month ? <OldMonth<Activity> rows={old}>{(rows) => <Changes rows={rows} />}</OldMonth> : <Changes rows={data.activity || []} />}
      <Hint>{t('logHint')}</Hint>
    </Page>
  );
}

/** Day by day, of everyone or of one person. */
function Changes({ rows }: { rows: Activity[] }) {
  const { S, t, f } = useApp();
  const shown = rows.filter((a) => !S.logWho || a.user_id === S.logWho).slice(0, MOST);
  const days = new Map<string, Activity[]>();
  for (const a of shown) days.set(M.dayKey(a.at), [...(days.get(M.dayKey(a.at)) ?? []), a]);
  return (
    <>
      <PersonPick rows={rows} />
      {!shown.length && <Empty>{t('logNone')}</Empty>}
      {[...days].map(([day, list]) => <Section key={day} title={f.dateLong(day)}><Rows>{list.map((a) => <Change key={a.id} a={a} />)}</Rows></Section>)}
    </>
  );
}
function PersonPick({ rows }: { rows: Activity[] }) {
  const { S, V, t } = useApp();
  const people = new Map(rows.filter((a) => a.user_id).map((a) => [a.user_id!, V.who(a.user_id) || a.email || '–']));
  if (people.size < 2) return null;
  return <Pick name="who" label={t('logWhoL')} data-logwho value={S.logWho} options={[['', t('logAll')], ...people]} onChange={(e) => set({ logWho: e.target.value })} />;
}
/** One change: who did what, when, and what it was about. */
function Change({ a }: { a: Activity }) {
  const app = useApp(), { V } = app, { who, text, more, bad } = changeLine(app, a);
  const mill = a.fields?.mill_id && V.snaps.length > 1 && V.snapOf(a.fields.mill_id)?.name;
  return <Row title={<>{who} <span className={bad ? 'neg' : undefined}>{text}</span></>} parts={[M.clock(a.at), ...more, mill]} />;
}
