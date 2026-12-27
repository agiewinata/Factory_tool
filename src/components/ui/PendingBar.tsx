'use client';

// Says that there is no signal, or that records still wait on this phone to be sent.
import { outbox } from '@/lib/outbox';
import { sendNow } from '@/lib/saves';
import { useApp } from '@/lib/store';
import { Note } from './Layout';

export default function PendingBar() {
  const { S, t } = useApp();
  const n = outbox().filter((x) => x.orgId === S.orgId).length;
  if (!n && S.online) return null;
  return (
    <Note tone="warn" icon="warning">
      {!S.online && <p>{t('offline')}</p>}
      {n > 0 && <p>{t('pendingN')(n)}</p>}
      {n > 0 && S.online && <div className="btns"><button className="btn" data-flush onClick={sendNow}>{t('sendNow')}</button></div>}
    </Note>
  );
}
