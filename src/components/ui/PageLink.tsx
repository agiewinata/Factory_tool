'use client';

// Links to other pages of the app. The addresses come from lib/pages.ts.
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { PAGES, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon from './Icon';

type LinkProps = Omit<ComponentProps<typeof Link>, 'href'>;

/** The page that is already open goes back to its top. */
const toTop = () => document.querySelector('.pv, .wm')?.scrollTo({ top: 0 });

/** <PageLink to="expenses">...</PageLink>, or with more in the address: to="mill" query="?id=..." */
export default function PageLink({ to, query = '', children, ...rest }: { to: PageName; query?: string; children: ReactNode } & LinkProps) {
  const address = PAGES[to].path + query;
  return (
    <Link href={address} prefetch={false} scroll={false} data-page={to} onClick={() => { if (location.pathname + location.search === address) toTop(); }} {...rest}>
      {children}
    </Link>
  );
}

/** A row in a menu that opens a page, with a number when something waits there. */
export function PageRow({ to }: { to: PageName }) {
  const { V, t } = useApp();
  const [name, line] = t('pages')[to];
  const count = PAGES[to].waiting?.(V) ?? 0;
  return (
    <PageLink to={to} className="row">
      <span style={{ color: 'var(--ink)' }}><Icon name={PAGES[to].icon} /></span>
      <div className="main"><div className="t">{name}{count > 0 && <> <span className="nb">{count}</span></>}</div><div className="s">{line}</div></div>
      <Icon name="chev" className="ico chev" />
    </PageLink>
  );
}
