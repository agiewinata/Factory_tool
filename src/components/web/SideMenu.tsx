'use client';

// The menu on the left: the button that records something, the pages this person may open, and their mills.
// Its look is in app/side-menu.css, its drawings in SideIcon.tsx, and its words under `side` in lib/words.
import { useEffect } from 'react';
import { addKinds, openSheet, toggleAdd } from '@/lib/actions';
import { mayOpen, PAGES, trail, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import LangSwitch from '../ui/Lang';
import PageLink from '../ui/PageLink';
import SideIcon, { type SideIconName } from './SideIcon';

type MenuPage = PageName & SideIconName;
const FIRST: MenuPage[] = ['home', 'alerts', 'warnings'];
const GROUPS = [
  { label: 'booksG', pages: ['history', 'stock', 'changes'] },
  { label: 'moneyG', pages: ['payments', 'expenses', 'cash', 'advances', 'margin', 'orders', 'approvals'] },
  { label: 'legalT', pages: ['permits', 'tax'] },
] as const satisfies readonly { label: string; pages: readonly MenuPage[] }[];
const LISTED = new Set<PageName>([...FIRST, ...GROUPS.flatMap(({ pages }) => pages), 'settings']);

/** `name`: the open page. */
export default function SideMenu({ name }: { name?: PageName }) {
  const { V, t } = useApp();
  // The line of the open page lights up, or else of the nearest page above it. A mill has a line of its own.
  const open = name && name !== 'mill' ? trail(name).find((page) => LISTED.has(page)) : undefined;
  const list = (pages: readonly MenuPage[]) => pages.filter((page) => mayOpen(V, page)).map((page) => <MenuLink key={page} to={page} on={page === open} />);
  return (
    <>
      <div className="fix">
        <div className="top"><span className="name"><SideIcon name="mill" />Giling</span><LangSwitch label /></div>
        {addKinds().length > 0 && <button className="rec" data-add onClick={toggleAdd}><SideIcon name="plus" />{t('side').add}</button>}
      </div>
      {/* It scrolls when the window is low; a shadow at its edge then says that there is more. */}
      <nav className="all" aria-label="Menu">
        {list(FIRST)}
        {GROUPS.map(({ label, pages }) => {
          const links = list(pages);
          return links.length > 0 && <section key={label}><h2>{t(label)}</h2>{links}</section>;
        })}
        <h2>{t('mills')}</h2>
        <MillLinks on={name === 'mill'} />
      </nav>
      <nav className="foot" aria-label={V.company}><p>{V.company}</p>{list(['settings'])}</nav>
    </>
  );
}

/** One page in the menu, with how many things wait there. */
function MenuLink({ to, on }: { to: MenuPage; on: boolean }) {
  const { V, t } = useApp(), names: Partial<Record<PageName, string>> = t('side').names;
  const count = PAGES[to].waiting?.(V) ?? 0;
  // On a low window the open page can be out of sight in the menu.
  useEffect(() => { if (on) document.querySelector('.side .all [aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return (
    <PageLink to={to} aria-current={on ? 'page' : undefined}>
      <SideIcon name={to} />{names[to] ?? t('pages')[to][0]}{count > 0 && <span className="num">{count}</span>}
    </PageLink>
  );
}
/** The mills, and for the owner a line to add one. */
function MillLinks({ on }: { on: boolean }) {
  const { S, V, t } = useApp();
  return (
    <>
      {V.snaps.map((s) => (
        <PageLink key={s.id} to="mill" query={`?id=${s.id}`} data-wmill={s.id} aria-current={on && S.mill === s.id ? 'page' : undefined}>
          <SideIcon name="mill" />{s.name}
        </PageLink>
      ))}
      {V.owner && <button className="line" data-newmill onClick={() => openSheet({ kind: 'newmill' })}><SideIcon name="plus" />{t('addMill')}</button>}
    </>
  );
}
