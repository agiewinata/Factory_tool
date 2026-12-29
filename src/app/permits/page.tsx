'use client';

// The business permits with the day they end, and the ones a rice mill usually needs that are not recorded yet.
import { useApp } from '@/lib/store';
import { openSheet } from '@/lib/actions';
import { hideRecord } from '@/lib/saves';
import Documents from '@/components/shared/Documents';
import * as M from '@/lib/model';
import type { Id, PermitKind } from '@/lib/types';
import Icon from '@/components/ui/Icon';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';

/** Opens the permit form: for a new permit, or to renew the one with id `renew`. */
const openForm = (permit: PermitKind, renew: Id | null = null) => openSheet({ kind: 'permit', permit, renew });

export default function PermitsPage() {
  const { V, t } = useApp();
  const mayAdd = V.canSee('permitsAdd');
  const missing = M.PERMIT_CORE.filter((k) => !V.permits.some((p) => p.kind === k));
  return (
    <Page name="permits">
      {V.permits.length ? V.permits.map((p) => <PermitRow key={p.id} p={p} mayAdd={mayAdd} />) : <Empty>{t('permitNone')}</Empty>}
      {mayAdd && <button className="pill y" style={{ margin: '16px 0 4px' }} data-permit="other" onClick={() => openForm('other')}><Icon name="plus" />{t('permitAdd')}</button>}
      {mayAdd && missing.length > 0 && (
        <>
          <Heading>{t('permitSuggest')}</Heading>
          {missing.map((k) => (
            <button key={k} className="row" data-permit={k} onClick={() => openForm(k)}>
              <span className="pls" style={{ color: 'var(--ink)' }}><Icon name="plus" /></span>
              <div className="main">
                <div className="t" style={{ fontSize: 16 }}>{t('permitKinds')[k][0]}</div>
                <div className="s" style={{ display: 'block' }}>{t('permitKinds')[k][1]}</div>
              </div>
              <Icon name="chev" className="ico chev" />
            </button>
          ))}
        </>
      )}
      <p className="e-note">{t('permitAdvice')}</p>
    </Page>
  );
}

/** One permit, with buttons to renew or delete it for those who may. */
function PermitRow({ p, mayAdd }: { p: M.PermitRow; mayAdd: boolean }) {
  const { V, t } = useApp();
  return (
    <div className="row pmt" style={{ alignItems: 'flex-start' }}>
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{p.name}</div>
        <div className="s" style={{ display: 'block' }}>{p.mill_id ? V.mill.name : t('allBiz')}{p.number ? ` · ${p.number}` : ''}</div>
        <div className="s" style={{ display: 'block', marginTop: 2 }}><EndsWhen p={p} /></div>
        <Documents permit={p} mayAdd={mayAdd} />
        {mayAdd && (
          <div className="acts" style={{ display: 'flex', gap: 18, marginTop: 8 }}>
            {p.expires_on && <button className="swap" style={{ color: 'var(--ink)' }} data-permit={p.kind} data-renew={p.id} onClick={() => openForm(p.kind, p.id)}>{t('permitRenew')}</button>}
            <button className="swap" data-hide={`permits:${p.id}`} onClick={() => hideRecord('permits', p.id)}>{t('hideRow')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** "Ends in 12 days", in colour when it is close or past. */
function EndsWhen({ p }: { p: M.PermitRow }) {
  const { t, f } = useApp();
  if (p.state === 'gone') return <span className="neg">{t('permitGone')(p.daysLeft!)}</span>;
  if (p.state === 'soon') return <span className="wrn">{t('permitSoon')(p.daysLeft!)}</span>;
  return p.state === 'ok' ? t('permitOk')(f.dateYear(p.expires_on!)) : t('permitForever');
}
