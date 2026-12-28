'use client';

// Changes: who deleted, paid, approved or changed a record in the last 30 days.
import { Fragment } from 'react';
import { set, useApp, type App } from '@/lib/store';
import * as M from '@/lib/model';
import type { Activity } from '@/lib/types';
import type { Words } from '@/lib/i18n';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import TwoFigures from '@/components/shared/TwoFigures';

export default function ChangesPage() {
  const { S, data, t, f } = useApp();
  const rows = data.activity || [];
  const shown = rows.filter((a) => !S.logWho || a.user_id === S.logWho).slice(0, 200);
  const deleted = rows.filter((a) => M.isDelete(data, a)).length;
  return (
    <Page name="changes">
      <TwoFigures figures={[
        { label: t('logN'), value: rows.length, note: t('log30') },
        { label: t('logHides'), value: deleted, color: deleted ? 'wrn' : '', note: t('log30') },
      ]} />
      <p className="lab" style={{ margin: '12px 0 0' }}>{t('logHint')}</p>
      <PersonPick rows={rows} />
      <Heading>{t('logList')}</Heading>
      {!shown.length && <Empty>{t('logNone')}</Empty>}
      {shown.map((a, i) => {
        const day = M.dayKey(a.at), newDay = !i || M.dayKey(shown[i - 1].at) !== day;
        return <Fragment key={a.id}>{newDay && <div className="lday">{f.dateLong(day)}</div>}<Change a={a} /></Fragment>;
      })}
    </Page>
  );
}

/** Show the changes of one person only. */
function PersonPick({ rows }: { rows: Activity[] }) {
  const { S, t } = useApp();
  const people = new Map(rows.filter((a) => a.user_id).map((a) => [a.user_id!, a.email]));
  if (people.size < 2) return null;
  return (
    <label className="fld" style={{ marginTop: 14 }}><span>{t('logWhoL')}</span>
      <select data-logwho value={S.logWho} onChange={(e) => set({ logWho: e.target.value })}>
        <option value="">{t('logAll')}</option>
        {[...people].map(([id, email]) => <option key={id} value={id}>{email || t('someone')}</option>)}
      </select>
    </label>
  );
}

/** One change: who did what, when, and the amount when there is one. A record that was put right also says what it was before. */
function Change({ a }: { a: Activity }) {
  const { V, data, t, f } = useApp();
  const fixed = M.fixOf(data, a);
  const { who, text, amount, bad } = describe(a, fixed, t, f);
  const mill = a.fields?.mill_id && V.snaps.length > 1 ? ` · ${V.snapOf(a.fields.mill_id)?.name || ''}` : '';
  return (
    <div className="row log">
      <span className={bad ? 'dot neg' : 'dot'} style={{ color: bad ? 'var(--bad)' : 'var(--ink3)' }} />
      <div className="main">
        <div className="s" style={{ display: 'block', color: 'var(--ink)', fontSize: 15 }}><b>{who}</b> {text}</div>
        {fixed && <div className="s">{t('logFrom')([kgOf(a.fields || {}, f), a.fields?.price_per_kg && `${f.rp(Number(a.fields.price_per_kg))}/kg`].filter(Boolean).join(', '))}</div>}
        <div className="s">{M.clock(a.at)}{mill}</div>
      </div>
      {amount != null && <div className="r" style={{ fontSize: 15 }}>{f.rp(Number(amount))}</div>}
    </div>
  );
}

/** The changes with a verb of their own ("deleted", "marked paid"); the first one that fits is used, any other says "changed". */
const VERBS = ['deleted_at', 'pay_ok_at', 'approved_at', 'paid', 'closed_at', 'done_at', 'last_service_on'] as const;
type Fields = Record<string, any>;
const kgOf = (r: Fields, f: App['f']) => { const kg = r.gross_kg ?? r.kg ?? r.rice_kg; return kg != null ? `${f.fmt(Number(kg))} kg` : ''; };

/** A change in words: "budi" + "deleted a paddy purchase 1.250 kg". A record that was put right goes by its right numbers. */
function describe(a: Activity, fixed: M.Fixed | undefined, t: App['t'], f: App['f']) {
  const changed = a.changed || [], r: Fields = fixed || a.fields || {};
  const verb = a.action === 'DELETE' ? 'DELETE' : VERBS.find((x) => changed.includes(x)) || 'other';
  const thing = t('logThing')[a.table_name as keyof Words['logThing']] || a.table_name;
  const what = kgOf(r, f) || r.name || r.plate || r.email || '';
  const parts = verb === 'other' && changed.length ? ` (${changed.map((c) => t('logField')[c as keyof Words['logField']] || c).join(', ')})` : '';
  return {
    who: a.email ? a.email.split('@')[0] : t('someone'),
    text: `${fixed ? t('logFixed') : t('logVerb')[verb]} ${thing}${what ? ` ${what}` : ''}${parts}`,
    amount: r.amount_rp ?? (r.total_rp != null ? Number(r.total_rp) - Number(r.advance_rp || 0) : null) ?? r.counted_rp,
    bad: !fixed && (verb === 'deleted_at' || verb === 'DELETE'),
  };
}
