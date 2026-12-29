'use client';

// The top of a page: its name with a line below it, and on the phone the back arrow. Both come from the lists of pages
// (lib/pages.ts, and `pages` in lib/i18n.ts), so a page file only holds what is on the page.
import type { ReactNode } from 'react';
import { goBack } from '@/lib/nav';
import { PAGES, trail, type PageName } from '@/lib/pages';
import { useApp, useBase } from '@/lib/store';
import { MillName } from '../shared/MillPicker';
import Icon from './Icon';
import PageLink from './PageLink';

interface Props {
  name: PageName;
  /** Other words than the page's own name and line. */
  title?: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
}

export default function Page({ name, title, sub, children }: Props) {
  const { S, t } = useApp();
  const [words, line] = t('pages')[name];
  const head = { title: title ?? words, sub: sub ?? line };
  if (S.mode === 'phone') {
    return (
      <>
        <PhoneTop name={name} />
        <h1 className="ttl">{head.title}</h1>
        {head.sub && <p className="lab" style={{ fontSize: 16 }}>{head.sub}</p>}
        {children}
        <div style={{ height: 24 }} />
      </>
    );
  }
  return (
    <>
      <WebBar name={name} />
      <div className="wh"><div><h1>{head.title}</h1><p>{head.sub}</p></div></div>
      <div>{children}</div>
    </>
  );
}

/** On the phone: the back arrow, or today's date on the pages of the bottom menu, and which mill the page is about. */
function PhoneTop({ name }: { name: PageName }) {
  const { V, f } = useApp(), { parent, company } = PAGES[name];
  return (
    <div className={`ptop${parent ? ' dhd' : ''}`}>
      {parent ? <BackArrow from={name} /> : <span className="d">{f.dateLong(V.day)}</span>}
      {!company && <MillName />}
    </div>
  );
}
export function BackArrow({ from }: { from: PageName }) {
  const { isId } = useBase();
  return <button className="back" data-back onClick={() => goBack(from)} aria-label={isId ? 'Kembali' : 'Back'}><Icon name="back" /></button>;
}

/** The line at the top of every page on a computer: the mill or "Giling", and the pages above this one. */
export function WebBar({ name, children }: { name: PageName; children?: ReactNode }) {
  const { V, t } = useApp();
  const above = trail(name).slice(1).filter((p) => p !== 'home' && p !== 'menu').reverse();
  return (
    <div className="wbar">
      <span className="crumb">{PAGES[name].company ? 'Giling' : V.mill.name} / {above.map((p) => <PageLink key={p} to={p}>{t('pages')[p][0]} / </PageLink>)}<b>{children ?? t('pages')[name][0]}</b></span>
      <span className="sp" />{V.many && <span className="lab">{t('keys')}</span>}
    </div>
  );
}
