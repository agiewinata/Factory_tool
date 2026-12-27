'use client';

// The menu on the left: the pages this person may open, their mills, the add button and the language.
import { Fragment } from 'react';
import { addKinds, toggleAdd } from '@/lib/actions';
import { GROUPS, mayOpen, PAGES, trail, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import AddMillButton from '../shared/AddMillButton';
import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import PageLink from '../ui/PageLink';
import { statusClass } from '../ui/Row';

const FIRST: PageName[] = ['home', 'margin', 'alerts', 'history', 'settings'];

/** `name`: the open page. */
export default function SideMenu({ name }: { name?: PageName }) {
  const { S, V, t } = useApp();
  const open = name ? trail(name) : [];
  const list = (pages: readonly PageName[]) => pages.filter((p) => mayOpen(V, p)).map((p) => <MenuLink key={p} to={p} on={open.includes(p) && name !== 'mill'} />);
  return (
    <>
      <div className="brand"><Icon name="mill" />Giling</div>
      {S.orgs.length > 0 && <div className="lab" style={{ padding: '0 10px 10px' }}>{V.company}</div>}
      {list(FIRST)}
      {GROUPS.map(({ label, pages }) => {
        const links = list(pages);
        return links.length > 0 && <Fragment key={label}><div className="gl">{t(label)}</div>{links}</Fragment>;
      })}
      <div className="gl">{t('mills')}</div>
      <MillLinks on={name === 'mill'} />
      <AddMillButton />
      <div className="foot">
        {addKinds().length > 0 && <button className="pill y" data-add style={{ width: '100%' }} onClick={toggleAdd}><Icon name="plus" />{t('add')}</button>}
        <LangSwitch style={{ justifyContent: 'space-between' }} />
      </div>
    </>
  );
}

/** One page in the menu, with how many things wait there, or else the letter that opens it. */
function MenuLink({ to, on }: { to: PageName; on: boolean }) {
  const { V, t } = useApp();
  const { icon, letter, waiting } = PAGES[to], count = waiting?.(V) ?? 0;
  return (
    <PageLink to={to} className="nv" aria-current={on ? 'page' : undefined}>
      <Icon name={to === 'home' ? 'grid' : icon} />{t('pages')[to][0]}
      {count > 0 ? <span className="c">{count}</span> : letter && <span className="k">{letter}</span>}
    </PageLink>
  );
}

/** The mills, each with a coloured dot for its state. The keys 1 to 9 open the first nine. */
function MillLinks({ on }: { on: boolean }) {
  const { S, V } = useApp();
  return V.snaps.map((s, i) => (
    <PageLink key={s.id} to="mill" query={`?id=${s.id}`} className="nv" data-wmill={s.id} aria-current={on && S.mill === s.id ? 'page' : undefined}>
      <span className={statusClass(V.status(s))} style={{ display: 'inline-flex', width: 22, justifyContent: 'center' }}><span className="dot" /></span>
      {s.name}
      {i < 9 && <span className="k">{i + 1}</span>}
    </PageLink>
  ));
}
