'use client';

// The menu on the left: the open mill, the button that records something, and the pages this person may open.
// Its look is in app/side-menu.css, and the names that are its own are under `side` in lib/words.
import { useEffect, useState } from 'react';
import { addKinds, toggleAdd } from '@/lib/actions';
import { FIRST, GROUPS, mayOpen, PAGES, trail, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import AddMill from '../shared/AddMill';
import { MillChoices } from '../shared/MillPicker';
import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import PageLink from '../ui/PageLink';

const LISTED = new Set<PageName>([...FIRST, ...GROUPS.flatMap(({ pages }) => pages), 'settings']);

/** `name`: the open page. Its line lights up, or else the one of the nearest page above it. */
export default function SideMenu({ name }: { name?: PageName }) {
  const { V, company, t } = useApp();
  const open = name && trail(name).find((page) => LISTED.has(page));
  const list = (pages: readonly PageName[]) => pages.filter((page) => mayOpen(V, page)).map((page) => <MenuLink key={page} to={page} on={page === open} />);
  return (
    <>
      <div className="top"><span className="brand"><Icon name="mill" />Giling</span><LangSwitch label /></div>
      <MillSwitch />
      {addKinds().length > 0 && <button className="pill y" data-add onClick={toggleAdd}><Icon name="plus" />{t('side').add}</button>}
      {/* It scrolls when the window is low, and fades out where there is more. */}
      <nav className="all" aria-label="Menu">
        {list(FIRST)}
        {GROUPS.map(({ label, pages }) => {
          const links = list(pages);
          return links.length > 0 && <section key={label}><h2>{t(label)}</h2>{links}</section>;
        })}
      </nav>
      <nav className="foot" aria-label={company}><p>{company}</p>{list(['settings'])}</nav>
    </>
  );
}

/** The name of the open mill. A click shows the others below it, and for the owner a line to add one. */
function MillSwitch() {
  const { V, t } = useApp();
  const [on, setOn] = useState(false);
  const more = V.many || V.owner;
  return (
    <div className="mills">
      <button className="line now" data-millswitch aria-expanded={more ? on : undefined} disabled={!more} onClick={() => setOn(!on)}>
        <Icon name="mill" /><span><small>{t('openMillL')}</small>{V.mill.name}</span>{more && <Icon name="chev" className="ico chev" />}
      </button>
      {on && <div className="reveal" onClick={() => setOn(false)}><MillChoices names /><AddMill className="line" /></div>}
    </div>
  );
}

/** One page in the menu, with how many things wait there. */
function MenuLink({ to, on }: { to: PageName; on: boolean }) {
  const { V, t } = useApp(), names: Partial<Record<PageName, string>> = t('side').names;
  const count = PAGES[to].waiting?.(V) ?? 0;
  // On a low window the open page can be out of sight in the menu.
  useEffect(() => { if (on) document.querySelector('.side .all [aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return (
    <PageLink to={to} aria-current={on ? 'page' : undefined}>
      <Icon name={PAGES[to].icon} />{names[to] ?? t('pages')[to][0]}{count > 0 && <span className="num">{count}</span>}
    </PageLink>
  );
}
