'use client';

// Links to other pages of the app. The addresses come from lib/pages.ts.
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { PAGES, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import { Row } from './Row';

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

/** "See all" next to a heading. */
export const SeeAll = ({ to, children }: { to: PageName; children: ReactNode }) => <PageLink to={to} className="link">{children}</PageLink>;

/** A row in a menu that opens a page: its name, and a line on what is there. */
export function PageRow({ to }: { to: PageName }) {
  const [name, line] = useApp().t('pages')[to];
  return <Row icon={PAGES[to].icon} title={name} parts={[line]} to={to} />;
}
