'use client';

// What needs a look, the most urgent at the top.
import { useApp } from '@/lib/store';
import { dismiss } from '@/lib/actions';
import { mayOpen } from '@/lib/pages';
import type { Alert } from '@/lib/model';
import type { Words } from '@/lib/i18n';
import { Empty } from '../ui/Layout';
import PageLink from '../ui/PageLink';

export default function AlertList() {
  const { V, t } = useApp();
  if (!V.alerts.length) return <Empty pad={28}>{t('allDone')}</Empty>;
  return V.alerts.map((a, k) => <AlertRow key={a.id} a={a} k={k} />);
}

function AlertRow({ a, k }: { a: Alert; k: number }) {
  const { t, f } = useApp();
  // A warning sign (a.sig) has its own set of words.
  const [title, more] = a.sig ? t('sig')[a.kind as keyof Words['sig']](a, f) : t('al')[a.kind as keyof Words['al']](a, f);
  return (
    <div className="row reveal" style={{ animationDelay: `${k * 0.06}s`, alignItems: 'flex-start' }}>
      <span className={`dot ${a.level === 'bad' ? 'neg' : 'wrn'}`} style={{ marginTop: 9, color: `var(--${a.level})` }} />
      <div className="main">
        <div className="t">{title}</div>
        <div className="s" style={{ display: 'block' }}>{more}</div>
        <div className="acts" style={{ display: 'flex', gap: 18, marginTop: 8 }}>
          <SeeLink a={a} />
          <button className="swap" data-done={a.id} onClick={() => dismiss(a.id)}>{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

/** Opens the page or the mill that the alert is about. */
function SeeLink({ a }: { a: Alert }) {
  const { V, t } = useApp();
  const look = { className: 'swap', style: { color: 'var(--ink)' } };
  if (a.go && mayOpen(V, a.go)) return <PageLink to={a.go} {...look}>{t('see')}</PageLink>;
  return a.mill && <PageLink to="mill" query={`?id=${a.mill}`} {...look} data-mill={a.mill}>{t('see')}</PageLink>;
}
