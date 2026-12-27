'use client';

// Small things that sit in a list row: "not sent yet", the delete cross, the state of a mill.
import { useApp } from '@/lib/store';
import { hideRecord, sendNow } from '@/lib/saves';
import { outbox } from '@/lib/outbox';
import type { Table } from '@/lib/records';
import type { MillStatus } from '@/lib/view';
import Icon from './Icon';

/** " · not sent yet" after a record that still waits on this phone. */
export function Waiting({ r }: { r: { _pending?: boolean } }) {
  const { t } = useApp();
  return r._pending ? <> <span className="pend">· {t('pending')}</span></> : null;
}

/** The cross that deletes a record (it asks first). */
export function HideButton({ table, id, className = 'gx', label }: { table: Table; id: string; className?: 'gx' | 'hide'; label?: string }) {
  const { t } = useApp();
  return <button className={className} data-hide={`${table}:${id}`} onClick={() => hideRecord(table, id)} aria-label={label || t('hideRow')}><Icon name="x" /></button>;
}

/** "Haurgeulis · " in front of a line, when there is more than one mill. */
export function millPrefix(V: ReturnType<typeof useApp>['V'], id?: string | null) {
  return V.snaps.length > 1 && id ? `${V.snapOf(id)?.name || ''} · ` : '';
}

export const statusClass = (st: MillStatus) => (st === 'run' ? 'pos live' : st === 'alert' ? 'neg live' : '');
/** A dot and a word: running, needs a look or stopped. */
export function MillState({ st }: { st: MillStatus }) {
  const { t } = useApp();
  return <span className={statusClass(st)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span className="dot" />{t(st)}</span>;
}

/** The grey bar that says there is no signal, or that records still wait to be sent. */
export function PendingBar() {
  const { S, t } = useApp();
  const n = outbox().filter((x) => x.orgId === S.orgId).length;
  if (!n && S.online) return null;
  return (
    <div className="pbar">
      {!S.online && <span>{t('offline')}</span>}
      {n > 0 && <span>{t('pendingN')(n)}</span>}
      {n > 0 && S.online && <button className="swap" data-flush onClick={sendNow}>{t('sendNow')}</button>}
    </div>
  );
}
