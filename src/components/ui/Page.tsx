'use client';

// The top of a page: its name and the way back. The name comes from the words (`pages` in lib/words), so a page file only holds what is on the page.
// What a page is for stands in the menu; here the first thing below the name is what is on it.
import type { ReactNode } from 'react';
import { goBack } from '@/lib/nav';
import { PAGES, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon from './Icon';

interface Props {
  name: PageName;
  /** Another name than the page's own, and a line below it. */
  title?: ReactNode;
  sub?: ReactNode;
  /** Buttons below the name. */
  actions?: ReactNode;
  children: ReactNode;
}

export default function Page({ name, title, sub, actions, children }: Props) {
  const { S, t } = useApp();
  const { parent } = PAGES[name];
  // On a computer the menu on the left is always there, so only the pages below another page need a way back.
  const back = parent && (S.mode === 'phone' || (parent !== 'menu' && parent !== 'home'));
  return (
    <div className="page">
      {back && <button className="up" data-back onClick={() => goBack(name)}><Icon name="back" />{t('back')}</button>}
      <div className="top">
        <h1>{title ?? t('pages')[name][0]}</h1>
        {sub && <p className="lab">{sub}</p>}
        {actions && <div className="btns">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
