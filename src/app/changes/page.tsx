'use client';

// Who deleted, paid, approved or changed a record in the last 30 days.
import { Empty, Hint, Rows, Section } from '@/components/ui/Layout';
import { Pick } from '@/components/ui/Form';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import type { Words } from '@/lib/i18n';
import * as M from '@/lib/model';
import { set, useApp, type App } from '@/lib/store';
import type { Activity } from '@/lib/types';

const MOST = 200;

export default function ChangesPage() {
  const { S, data, t, f } = useApp();
  const shown = (data.activity || []).filter((a) => !S.logWho || a.user_id === S.logWho).slice(0, MOST);
  const days = new Map<string, Activity[]>();
  for (const a of shown) days.set(M.dayKey(a.at), [...(days.get(M.dayKey(a.at)) ?? []), a]);
  return (
    <Page name="changes">
      <PersonPick rows={data.activity || []} />
      {!shown.length && <Empty>{t('logNone')}</Empty>}
      {[...days].map(([day, rows]) => <Section key={day} title={f.dateLong(day)}><Rows>{rows.map((a) => <Change key={a.id} a={a} />)}</Rows></Section>)}
      <Hint>{t('logHint')}</Hint>
    </Page>
  );
}

/** Show the changes of one person only. */
function PersonPick({ rows }: { rows: Activity[] }) {
  const { S, V, t } = useApp();
  const people = new Map(rows.filter((a) => a.user_id).map((a) => [a.user_id!, V.who(a.user_id) || a.email || '–']));
  if (people.size < 2) return null;
  return <Pick name="who" label={t('logWhoL')} data-logwho value={S.logWho} options={[['', t('logAll')], ...people]} onChange={(e) => set({ logWho: e.target.value })} />;
}

/** One change: who did what, when, and the amount when there is one. */
function Change({ a }: { a: Activity }) {
  const app = useApp(), { V, f } = app;
  const { who, text, amount, bad } = describe(a, app);
  const mill = a.fields?.mill_id && V.snaps.length > 1 && V.snapOf(a.fields.mill_id)?.name;
  return <Row title={<>{who} <span className={bad ? 'neg' : undefined}>{text}</span></>} parts={[M.clock(a.at), amount != null && f.rp(Number(amount)), mill]} />;
}

/** The changes with a verb of their own ("deleted", "marked paid"); the first one that fits is used, any other says "changed". */
const VERBS = ['deleted_at', 'pay_ok_at', 'approved_at', 'paid', 'closed_at', 'done_at', 'last_service_on'] as const;

/** A change in words: "Budi" + "deleted a paddy purchase, 1.250 kg". */
function describe(a: Activity, { V, t, f }: App) {
  const changed = a.changed || [], r = a.fields || {};
  const verb = a.action === 'DELETE' ? 'DELETE' : VERBS.find((x) => changed.includes(x)) || 'other';
  const thing = t('logThing')[a.table_name as keyof Words['logThing']] || a.table_name;
  const kg = r.gross_kg ?? r.kg ?? r.rice_kg;
  const what = kg != null ? `${f.fmt(Number(kg))} kg` : r.name || r.plate || r.email || '';
  const fields = verb === 'other' ? changed.map((c) => t('logField')[c as keyof Words['logField']]).filter(Boolean).join(', ') : '';
  const undone = verb === 'paid' && r.paid === false;
  return {
    who: V.who(a.user_id) || a.email?.split('@')[0] || t('someone'),
    text: [`${undone ? t('logUnpaid') : t('logVerb')[verb]} ${thing}`, what, fields].filter(Boolean).join(', '),
    amount: r.amount_rp ?? (r.total_rp != null ? Number(r.total_rp) - Number(r.advance_rp || 0) : null) ?? r.counted_rp,
    bad: verb === 'deleted_at' || verb === 'DELETE',
  };
}
