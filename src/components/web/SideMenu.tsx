'use client';

// The menu on the left: the pages this person may open, their mills, the add button and the language.
import { addKinds, goWeb, openMill, toggleAdd } from '@/lib/actions';
import { useApp, type WebView } from '@/lib/store';
import AddMillButton from '../shared/AddMillButton';
import Icon, { type IconName } from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import { statusClass } from '../ui/Row';

interface MenuItem { page: WebView; icon: IconName; label: string; /** The letter on the keyboard that opens it. */ letter?: string }

export default function SideMenu() {
  const { S, V, t } = useApp();
  const items: MenuItem[] = [
    { page: 'overview', icon: 'grid', label: t('overview'), letter: 'O' },
    ...(V.money ? [
      { page: 'margin', icon: 'coin', label: t('nMargin'), letter: 'U' },
      { page: 'money', icon: 'wallet', label: t('moneyT'), letter: 'B' },
    ] as const : []),
    ...(V.books.length ? [{ page: 'books', icon: 'book', label: t('booksT'), letter: 'K' }] as const : []),
    ...(V.watch.length ? [{ page: 'watch', icon: 'shield', label: t('watchT'), letter: 'P' }] as const : []),
    ...(V.legal ? [{ page: 'legal', icon: 'doc', label: t('legalT'), letter: 'L' }] as const : []),
    { page: 'history', icon: 'list', label: t('historyT'), letter: 'R' },
    { page: 'alerts', icon: 'bell', label: t('nAlerts') },
    { page: 'more', icon: 'more', label: t('settings') },
  ];
  return (
    <>
      <div className="brand"><Icon name="mill" />Giling</div>
      {S.orgs.length > 0 && <div className="lab" style={{ padding: '0 10px 10px' }}>{V.company}</div>}
      {items.map((x) => <PageButton key={x.page} {...x} />)}
      <div className="gl">{t('mills')}</div>
      <MillButtons />
      <AddMillButton />
      <div className="foot">
        {addKinds().length > 0 && <button className="pill y" data-add style={{ width: '100%' }} onClick={toggleAdd}><Icon name="plus" />{t('add')}</button>}
        <LangSwitch style={{ justifyContent: 'space-between' }} />
      </div>
    </>
  );
}

/** One page in the menu. "Alerts" shows how many there are, the others show their letter. */
function PageButton({ page, icon, label, letter }: MenuItem) {
  const { S, V } = useApp();
  return (
    <button className="nv" data-wv={page} aria-current={S.wv === page ? 'page' : undefined} onClick={() => goWeb(page)}>
      <Icon name={icon} />{label}
      {page === 'alerts' && V.alerts.length > 0 ? <span className="c">{V.alerts.length}</span> : letter && <span className="k">{letter}</span>}
    </button>
  );
}

/** The mills, each with a coloured dot for its state. The keys 1 to 9 open the first nine. */
function MillButtons() {
  const { S, V } = useApp();
  return V.snaps.map((s, i) => (
    <button key={s.id} className="nv" data-wmill={s.id} aria-current={S.wv === 'mill' && S.mill === s.id ? 'page' : undefined} onClick={() => openMill(s.id)}>
      <span className={statusClass(V.status(s))} style={{ display: 'inline-flex', width: 22, justifyContent: 'center' }}><span className="dot" /></span>
      {s.name}
      {i < 9 && <span className="k">{i + 1}</span>}
    </button>
  ));
}
