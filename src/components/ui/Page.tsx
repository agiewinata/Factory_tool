'use client';

// The top of a page: its name, a line below it, and the way back. The name and the line come from the words (`pages` in lib/words),
// so a page file only holds what is on the page.
import type { ReactNode } from 'react';
import { goBack } from '@/lib/nav';
import { PAGES, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon from './Icon';

interface Props {
  name: PageName;
  /** Other words than the page's own name and line. */
  title?: ReactNode;
  sub?: ReactNode;
  /** Buttons below the name. */
  actions?: ReactNode;
  children: ReactNode;
}

export default function Page({ name, title, sub, actions, children }: Props) {
  const { S, t } = useApp();
  const [words, line] = t('pages')[name], { parent } = PAGES[name];
  // On a computer the menu on the left is always there, so only the pages below another page need a way back.
  const back = parent && (S.mode === 'phone' || (parent !== 'menu' && parent !== 'home'));
  const below = sub ?? line;
  return (
    <div className="page">
      {back && <button className="up" data-back onClick={() => goBack(name)}><Icon name="back" />{t('back')}</button>}
      <div className="top">
        <h1>{title ?? words}</h1>
        {below && <p className="lab">{below}</p>}
        {actions && <div className="btns">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
