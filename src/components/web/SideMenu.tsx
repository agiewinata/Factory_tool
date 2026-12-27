'use client';

// The menu on the left: the button that records something, the pages this person may open, and their mills.
import { useEffect } from 'react';
import { addKinds, toggleAdd } from '@/lib/actions';
import { GROUPS, mayOpen, PAGES, trail, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import PageLink from '../ui/PageLink';

const FIRST: PageName[] = ['home', 'profit', 'alerts'];

/** `name`: the open page. */
export default function SideMenu({ name }: { name?: PageName }) {
  const { V, t } = useApp();
  const open = name && name !== 'mill' ? trail(name) : [];
  const list = (pages: readonly PageName[]) => pages.filter((p) => mayOpen(V, p)).map((p) => <MenuLink key={p} to={p} on={open.includes(p)} />);
  return (
    <>
      <div className="fix">
        <div className="bar"><span className="brand"><Icon name="mill" />Giling</span><LangSwitch /></div>
        {addKinds().length > 0 && <button className="btn y wide" data-add onClick={toggleAdd}><Icon name="plus" />{t('add')}</button>}
      </div>
      {/* It scrolls when the window is low; a shadow at its edge then says that there is more. */}
      <nav className="all" aria-label="Menu">
        {list(FIRST)}
        {GROUPS.map(({ label, pages }) => {
          const links = list(pages);
          return links.length > 0 && <section key={label}><h2 className="gl">{t(label)}</h2>{links}</section>;
        })}
        <h2 className="gl">{t('mills')}</h2>
        <MillLinks on={name === 'mill'} />
      </nav>
      <nav className="foot" aria-label={V.company}><p className="lab">{V.company}</p>{list(['settings'])}</nav>
    </>
  );
}

/** One page in the menu, with how many things wait there. */
function MenuLink({ to, on }: { to: PageName; on: boolean }) {
  const { V, t } = useApp();
  const { icon, waiting } = PAGES[to], count = waiting?.(V) ?? 0;
  // On a low window the open page can be out of sight in the menu.
  useEffect(() => { if (on) document.querySelector('.side .all [aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return (
    <PageLink to={to} className="nv" aria-current={on ? 'page' : undefined}>
      <Icon name={icon} />{t('pages')[to][0]}{count > 0 && <span className="num">{count}</span>}
    </PageLink>
  );
}
function MillLinks({ on }: { on: boolean }) {
  const { S, V } = useApp();
  return V.snaps.map((s) => (
    <PageLink key={s.id} to="mill" query={`?id=${s.id}`} className="nv" data-wmill={s.id} aria-current={on && S.mill === s.id ? 'page' : undefined}>
      <Icon name="mill" />{s.name}
    </PageLink>
  ));
}
