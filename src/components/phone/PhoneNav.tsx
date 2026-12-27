'use client';

// The menu at the bottom of the phone, with the button that records something in the middle. All other pages are on the menu page.
import { addKinds, toggleAdd } from '@/lib/actions';
import { mayOpen, PAGES, trail, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';
import PageLink from '../ui/PageLink';

/** `name`: the open page. The tab it belongs to is marked. */
export default function PhoneNav({ name }: { name?: PageName }) {
  const { V, t } = useApp();
  const current = name && trail(name).at(-1);
  const tab = (to: PageName) => {
    if (!mayOpen(V, to)) return null;
    const count = PAGES[to].waiting?.(V) ?? 0;
    return (
      <PageLink to={to} aria-current={current === to ? 'page' : undefined}>
        <Icon name={PAGES[to].icon} />{count > 0 && <span className="num">{count}</span>}<span>{t('pages')[to][0]}</span>
      </PageLink>
    );
  };
  return (
    <nav className="pnav" id="pnav" aria-label="Menu">
      {tab('home')}
      {tab('profit')}
      {addKinds().length > 0 && <button className="add" data-add onClick={toggleAdd}><i><Icon name="plus" /></i><span>{t('add')}</span></button>}
      {tab('alerts')}
      {tab('menu')}
    </nav>
  );
}
