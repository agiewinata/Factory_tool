'use client';

// What needs a look, the most urgent at the top.
import { set, useApp } from '@/lib/store';
import { dismiss, go, openMill } from '@/lib/actions';
import type { Alert } from '@/lib/model';
import type { Words } from '@/lib/i18n';
import { Empty } from '../ui/Layout';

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
          <SeeButton a={a} />
          <button className="swap" data-done={a.id} onClick={() => dismiss(a.id)}>{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

/** Opens the screen or the mill that the alert is about. */
function SeeButton({ a }: { a: Alert }) {
  const { V, t } = useApp();
  const { go: screen, mill } = a;
  if (screen && (screen === 'legal' ? V.legal : V.watch.length > 0)) {
    const open = () => {
      if (screen === 'legal') { go('legal', 'in-push'); return; }
      set({ watch: screen });
      go('watch', 'in-push');
    };
    return <button className="swap" style={{ color: 'var(--ink)' }} data-watchgo={screen} onClick={open}>{t('see')}</button>;
  }
  if (!mill) return null;
  return <button className="swap" style={{ color: 'var(--ink)' }} data-mill={mill} onClick={() => openMill(mill)}>{t('see')}</button>;
}
