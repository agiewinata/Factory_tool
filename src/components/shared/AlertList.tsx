'use client';

// What needs a look, the most urgent at the top.
import { useApp } from '@/lib/store';
import { dismiss, setMill } from '@/lib/actions';
import { mayOpen } from '@/lib/pages';
import { finishNotice } from '@/lib/saves-desk';
import type { Alert } from '@/lib/model';
import type { Words } from '@/lib/i18n';
import { Empty } from '../ui/Layout';
import PageLink from '../ui/PageLink';

/** The alerts of the open mill, or another `list`; `named` puts the name of the mill with each. */
export default function AlertList({ list, named = false }: { list?: Alert[]; named?: boolean }) {
  const { V, t } = useApp();
  const alerts = list ?? V.alerts;
  if (!alerts.length) return <Empty pad={28}>{t('allDone')}</Empty>;
  return alerts.map((a, k) => <AlertRow key={a.id} a={a} k={k} named={named} />);
}

function AlertRow({ a, k, named }: { a: Alert; k: number; named: boolean }) {
  const { mills, t, f } = useApp();
  const mill = named && a.mill ? mills.find((m) => m.id === a.mill)?.name : '';
  // A warning sign (a.sig) has its own set of words.
  const [title, more] = a.sig ? t('sig')[a.kind as keyof Words['sig']](a, f) : t('al')[a.kind as keyof Words['al']](a, f);
  return (
    <div className="row reveal" style={{ animationDelay: `${k * 0.06}s`, alignItems: 'flex-start' }}>
      <span className={`dot ${a.level === 'bad' ? 'neg' : 'wrn'}`} style={{ marginTop: 9, color: `var(--${a.level})` }} />
      <div className="main">
        <div className="t words">{title}</div>
        <div className="s" style={{ display: 'block' }}>{mill && `${mill} · `}{more}</div>
        <div className="acts" style={{ display: 'flex', gap: 18, marginTop: 8 }}>
          <SeeLink a={a} />
          <button className="swap" data-done={a.id} onClick={() => finish(a)}>{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

/** What somebody wrote is done for everyone at the mill, a warning sign stays away for good, and the rest comes back when it is still true in a week. */
const finish = (a: Alert) => (a.notice ? finishNotice(a.notice) : dismiss(a, !!a.sig));

/** Opens the page that the alert is about, at its own mill. */
function SeeLink({ a }: { a: Alert }) {
  const { V, t } = useApp();
  const look = { className: 'swap', style: { color: 'var(--ink)' } };
  const to = ([a.go, a.notice ? undefined : 'mill'] as const).find((page) => page && mayOpen(V, page));
  return to && <PageLink to={to} {...look} onClick={() => { if (a.mill) setMill(a.mill); }}>{t(to === 'mill' ? 'see' : 'view')}</PageLink>;
}
