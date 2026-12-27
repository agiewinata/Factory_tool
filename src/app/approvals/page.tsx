'use client';

// Money going out above the owner's limit waits here for a yes: advances, expenses, and payments to farmers.
import { Empty, Hint, Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { Row } from '@/components/ui/Row';
import { PhotoButton } from '@/components/shared/Receipts';
import { openRecord } from '@/lib/actions';
import { lineOf, type AnyRecord } from '@/lib/lines';
import * as M from '@/lib/model';
import { approve, refuseRecord } from '@/lib/saves';
import { useApp, type OpenTable } from '@/lib/store';
import type { Purchase } from '@/lib/types';

type Kind = 'advances' | 'expenses' | 'pay';

export default function ApprovalsPage() {
  const { V, t, f } = useApp(), { ok } = V;
  const lists = [['advances', t('okAdv'), ok.adv], ['expenses', t('okExp'), ok.exp], ['pay', t('okPay'), ok.pay]] as const;
  return (
    <Page name="approvals">
      {!ok.count && <Empty>{t('okNone')}</Empty>}
      {lists.map(([kind, title, rows]) => rows.length > 0 && <Section key={kind} title={title}><Rows>{rows.map((r) => <Request key={r.id} kind={kind} r={r} />)}</Rows></Section>)}
      <Hint>{V.limit ? t('okLimitNow')(f.rp(V.limit)) : t('okLimitNone')}</Hint>
      {V.owner && <PageLink to="rules" className="link">{t('okLimitEdit')}</PageLink>}
    </Page>
  );
}

/** One record that waits. The owner gets the buttons, others read that it waits. */
function Request({ kind, r }: { kind: Kind; r: AnyRecord & { created_by?: string | null } }) {
  const app = useApp(), { V, t, f } = app;
  const table: OpenTable = kind === 'pay' ? 'paddy_purchases' : kind, line = lineOf(app, table, r), by = V.who(r.created_by);
  const usual = kind === 'pay' && priceAgainstUsual(app, r as Purchase);
  return (
    <Row title={line.title} amount={kind === 'pay' ? f.rp(M.dueOf(r as Purchase)) : line.amount} parts={[f.when(r.created_at), by && t('okBy')(by), ...line.parts, usual]}>
      {V.owner ? (
        <>
          <button className="btn k" data-okyes={`${kind}:${r.id}`} onClick={() => approve(kind, r.id)}>{t(kind === 'pay' ? 'okPayYes' : 'okYes')}</button>
          {kind !== 'pay' && <button className="btn" data-okno={`${kind}:${r.id}`} onClick={() => refuseRecord(kind, r)}>{t('okNo')}</button>}
          {kind === 'pay' && <PhotoButton r={r as Purchase} />}
          <button className="link" data-see onClick={() => openRecord(table, r.id)}>{t('seeRecord')}</button>
        </>
      ) : <span className="wrn">{t('okWaitOwner')}</span>}
    </Row>
  );
}
/** "Rp7.900/kg, 6% above usual": what the owner wants to know before saying yes. */
function priceAgainstUsual({ V, t, f }: ReturnType<typeof useApp>, r: Purchase) {
  const usual = V.snapOf(r.mill_id)?.terms.paddy, price = Number(r.price_per_kg);
  if (!usual) return `${f.rp(price)}/kg`;
  const off = Math.round((price / usual - 1) * 100);
  return { text: t('priceOff')(f.rp(price), off), tone: off >= 10 ? 'neg' as const : '' as const };
}
