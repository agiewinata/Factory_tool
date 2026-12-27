'use client';

// Money going out above the owner's limit waits here for a yes or a no: advances, expenses, and payments to farmers.
import { useState } from 'react';
import { Empty, Hint, Lead, Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { Row } from '@/components/ui/Row';
import { PhotoButton } from '@/components/shared/Receipts';
import { openRecord } from '@/lib/actions';
import { findRecord, lineOf, type AnyRecord } from '@/lib/lines';
import * as M from '@/lib/model';
import { approve, refuse, tableOf, undecide, type Waiting } from '@/lib/saves';
import { useApp, type App } from '@/lib/store';
import type { Purchase } from '@/lib/types';

type Asked = AnyRecord & { created_by?: string | null };
/** Rows stay where they are after the owner decided, so a second tap never lands on the next one. */
function useKept(rows: Asked[]): Asked[] {
  const [kept, setKept] = useState(rows);
  const more = rows.filter((r) => !kept.some((x) => x.id === r.id));
  if (more.length) setKept([...kept, ...more]);
  return kept;
}

export default function ApprovalsPage() {
  const { V, t, f } = useApp(), { ok } = V;
  const total = [...ok.adv, ...ok.exp].reduce((sum, r) => sum + Number(r.amount_rp), 0) + ok.pay.reduce((sum, r) => sum + M.dueOf(r), 0);
  return (
    <Page name="approvals">
      {ok.count > 0 ? <Lead label={t(V.owner ? 'okWaitYou' : 'okWaitHim')} value={f.jt(total)} note={t('nRec')(ok.count)} /> : <Empty>{t('okNone')}</Empty>}
      <Requests kind="advances" title={t('okAdv')} rows={ok.adv} />
      <Requests kind="expenses" title={t('okExp')} rows={ok.exp} />
      <Requests kind="pay" title={t('okPay')} rows={ok.pay} />
      <Refused rows={ok.no} />
      <Hint>{V.limit ? t('okLimitNow')(f.rp(V.limit)) : t('okLimitNone')}</Hint>
      {V.owner && <PageLink to="rules" className="link">{t('okLimitEdit')}</PageLink>}
    </Page>
  );
}
function Requests({ kind, title, rows }: { kind: Waiting; title: string; rows: Asked[] }) {
  const kept = useKept(rows);
  return kept.length > 0 && <Section title={title}><Rows>{kept.map((r) => <Request key={r.id} kind={kind} r={r} waits={rows.some((x) => x.id === r.id)} />)}</Rows></Section>;
}

/** What the owner refused before this page was opened, with the reason. What is refused now stays in its own place, with "undo". */
function Refused({ rows }: { rows: Purchase[] }) {
  const { V, t, f } = useApp();
  const [before] = useState(() => rows.map((r) => r.id)), shown = rows.filter((r) => before.includes(r.id));
  return shown.length > 0 && (
    <Section title={t('okRefusedT')}>
      <Rows>
        {shown.map((r) => (
          <Row key={r.id} title={V.farmerName(r.farmer_id)} amount={f.rp(M.dueOf(r))} parts={[f.when(r.created_at), f.kilos(Number(r.net_kg)), { text: r.pay_no_why!, tone: 'neg' }]} data={{ 'data-refused': r.id }}>
            {V.owner && <button className="btn" data-yesafterall onClick={() => approve('pay', r.id)}>{t('okPayYes')}</button>}
            <button className="link" data-see onClick={() => openRecord('paddy_purchases', r.id)}>{t('seeRecord')}</button>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}

/** One record that waits. The owner gets the buttons; after a decision it says which one, with a way back. */
function Request({ kind, r, waits }: { kind: Waiting; r: Asked; waits: boolean }) {
  const app = useApp(), { V, t, f } = app;
  const table = tableOf(kind), line = lineOf(app, table, r), by = V.who(r.created_by);
  const usual = kind === 'pay' && priceAgainstUsual(app, r as Purchase);
  return (
    <Row title={line.title} amount={kind === 'pay' ? f.rp(M.dueOf(r as Purchase)) : line.amount} parts={[f.when(r.created_at), by && ((r as Purchase).replaces ? t('fixedBy')(t('okBy')(by)) : t('okBy')(by)), ...line.parts.filter((p) => typeof p === 'string'), usual]} data={{ 'data-asked': r.id }}>
      {V.owner && (waits ? (
        <>
          <button className="btn k" data-okyes={`${kind}:${r.id}`} onClick={() => approve(kind, r.id, '')}>{t(kind === 'pay' ? 'okPayYes' : 'okYes')}</button>
          <button className="btn" data-okno={`${kind}:${r.id}`} onClick={() => refuse(kind, r)}>{t(kind === 'pay' ? 'okPayNo' : 'okNo')}</button>
          {kind === 'pay' && <PhotoButton r={r as Purchase} />}
          <button className="link" data-see onClick={() => openRecord(table, r.id)}>{t('seeRecord')}</button>
        </>
      ) : <Decided kind={kind} r={r} />)}
    </Row>
  );
}
function Decided({ kind, r }: { kind: Waiting; r: Asked }) {
  const { data, t } = useApp(), now = findRecord(data, tableOf(kind), r.id) as Partial<Purchase> | undefined;
  const was = now && !now.pay_no_why ? 'yes' : 'no';
  return (
    <>
      <b className={was === 'yes' ? 'btn said pos' : 'btn said neg'} data-said={was}>{t(was === 'yes' ? 'okSaidYes' : 'okSaidNo')}</b>
      {!now?.paid && <button className="link" data-undecide={r.id} onClick={() => undecide(kind, r.id, was)}>{t('undo')}</button>}
    </>
  );
}
/** "Rp7.900/kg, 6% above usual": what the owner wants to know before saying yes. */
function priceAgainstUsual({ V, t, f }: App, r: Purchase) {
  const usual = V.snapOf(r.mill_id)?.terms.paddy, price = Number(r.price_per_kg);
  if (!usual) return `${f.rp(price)}/kg`;
  const off = Math.round((price / usual - 1) * 100);
  return { text: t('priceOff')(f.rp(price), off), tone: off >= 10 ? 'neg' as const : '' as const };
}
