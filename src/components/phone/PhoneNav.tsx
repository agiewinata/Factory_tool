'use client';

// The menu at the bottom of the phone, with the big + in the middle. All other pages are on the menu page.
import { addKinds, toggleAdd } from '@/lib/actions';
import { mayOpen, PAGES, trail, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';
import PageLink from '../ui/PageLink';

/** `name`: the open page. The tab it belongs to lights up. */
export default function PhoneNav({ name }: { name?: PageName }) {
  const { S, V, t } = useApp();
  const current = name && trail(name).at(-1);
  const tab = (to: PageName, label = t('pages')[to][0]) => {
    if (!mayOpen(V, to)) return null;
    const count = PAGES[to].waiting?.(V) ?? 0;
    return (
      <PageLink to={to} aria-current={current === to ? 'page' : undefined}>
        <Icon name={PAGES[to].icon} />{count > 0 && <span className="n">{count}</span>}<span>{label}</span>
      </PageLink>
    );
  };
  return (
    <nav className="pnav" id="pnav" aria-label="Menu">
      {tab('home', t('nHome'))}
      {tab('margin')}
      {addKinds().length > 0 && <button className={`add${S.sheet.on ? ' open' : ''}`} data-add onClick={toggleAdd} aria-label={t('add')}><Icon name="plus" /></button>}
      {tab('alerts')}
      {tab('menu')}
    </nav>
  );
}
