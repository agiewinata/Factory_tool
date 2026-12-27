'use client';

// "More" on the phone: the way to the other screens, then the settings.
import { useApp, type PhoneView } from '@/lib/store';
import { goPhone } from '@/lib/actions';
import type { PermitRow } from '@/lib/model';
import Icon, { type IconName } from '../ui/Icon';
import { PendingBar } from '../ui/Row';
import { ReportButton } from '../shared/Receipts';
import Settings from '../shared/Settings';

/** A permit that has run out, or does within 30 days. */
const isUrgent = (p: PermitRow) => p.state === 'gone' || (p.state === 'soon' && p.daysLeft! <= 30);

export default function MoreScreen() {
  const { S, V, t } = useApp();
  return (
    <>
      <div className="ptop"><span className="d">{S.email}</span></div>
      <h1 className="ttl">{t('settings')}</h1>
      <PendingBar />
      {V.watch.length > 0 && <LinkRow to="watch" icon="shield" title={t('watchT')} sub={t('watchS')} count={V.owner ? V.ok.count : 0} />}
      {V.money && <LinkRow to="money" icon="wallet" title={t('moneyT')} sub={t('moneyS')} />}
      {V.legal && <LinkRow to="legal" icon="doc" title={t('legalT')} sub={t('legalS')} count={V.permits.filter(isUrgent).length} />}
      {V.books.length > 0 && <LinkRow to="books" icon="book" title={t('booksT')} sub={t('booksS')} />}
      {V.canSee('history') && <LinkRow to="history" icon="list" title={t('historyT')} sub={t('historyS')} />}
      {V.canSee('report') && <div style={{ margin: '14px 0 4px' }}><ReportButton /></div>}
      <Settings />
    </>
  );
}

/** A row that opens another screen, with a number when something waits there. */
function LinkRow({ to, icon, title, sub, count = 0 }: { to: PhoneView; icon: IconName; title: string; sub: string; count?: number }) {
  return (
    <button className="row" data-go={to} onClick={() => goPhone(to)}>
      <span style={{ color: 'var(--ink)' }}><Icon name={icon} /></span>
      <div className="main"><div className="t">{title}{count > 0 && <> <span className="nb">{count}</span></>}</div><div className="s">{sub}</div></div>
      <Icon name="chev" className="ico chev" />
    </button>
  );
}
