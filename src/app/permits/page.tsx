'use client';

// The business permits with the day they end, and the ones a rice mill usually needs that are not recorded yet.
import { Empty, Hint, Lead, Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import { openSheet } from '@/lib/actions';
import type { Part } from '@/lib/lines';
import * as M from '@/lib/model';
import { hidePermit } from '@/lib/saves';
import { useApp, type App } from '@/lib/store';
import type { Id, PermitKind } from '@/lib/types';

/** Opens the permit form: for a new permit, or to renew the one with id `renew`. */
const openForm = (permit: PermitKind, renew: Id | null = null) => openSheet({ kind: 'permit', permit, renew });

export default function PermitsPage() {
  const app = useApp(), { V, t } = app;
  const mayAdd = V.canSee('permitsAdd');
  const first = V.permits.find((p) => p.expires_on); // the soonest first
  const missing = M.PERMIT_CORE.filter((k) => !V.permits.some((p) => p.kind === k));
  return (
    <Page name="permits" actions={mayAdd && <button className="btn k" data-permit="other" onClick={() => openForm('other')}>{t('permitAdd')}</button>}>
      {first && <Lead label={t('permitFirst')} value={first.name} note={endOf(app, first)} />}
      {V.permits.length ? <Rows>{V.permits.map((p) => <PermitLine key={p.id} p={p} mayAdd={mayAdd} />)}</Rows> : <Empty>{t('permitNone')}</Empty>}
      {mayAdd && missing.length > 0 && (
        <Section title={t('permitSuggest')}>
          <Rows>{missing.map((k) => <Row key={k} title={t('permitKinds')[k][0]} parts={[t('permitKinds')[k][1]]} data={{ 'data-permit': k }} onOpen={() => openForm(k)} />)}</Rows>
        </Section>
      )}
      <Hint>{t('permitAdvice')}</Hint>
    </Page>
  );
}

/** "Ends in 12 days", in colour when it is close or past. */
const ENDS: Record<M.PermitRow['state'], (app: App, p: M.PermitRow) => Part> = {
  gone: ({ t }, p) => ({ text: t('permitGone')(p.daysLeft!), tone: 'neg' }), soon: ({ t }, p) => ({ text: t('permitSoon')(p.daysLeft!), tone: 'wrn' }),
  ok: ({ t, f }, p) => t('permitOk')(f.dateYear(p.expires_on!)), none: ({ t }) => t('permitForever'),
};
const endOf = (app: App, p: M.PermitRow) => { const end = ENDS[p.state](app, p); return typeof end === 'object' && end ? <span className={end.tone}>{end.text}</span> : end; };
/** One permit, with buttons to renew or delete it for those who may. */
function PermitLine({ p, mayAdd }: { p: M.PermitRow; mayAdd: boolean }) {
  const app = useApp(), { V, t } = app;
  return (
    <Row title={p.name} parts={[ENDS[p.state](app, p), p.mill_id ? V.snapOf(p.mill_id)?.name : t('allBiz'), p.number]} data={{ 'data-permitrow': p.id }}>
      {mayAdd && (
        <>
          {p.expires_on && <button className="btn" data-permit={p.kind} data-renew={p.id} onClick={() => openForm(p.kind, p.id)}>{t('permitRenew')}</button>}
          <button className="link" data-hide={`permits:${p.id}`} onClick={() => hidePermit(p)}>{t('hide')}</button>
        </>
      )}
    </Row>
  );
}
