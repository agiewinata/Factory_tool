'use client';

// One row of a list: a name with its amount, a line below it, and buttons below that.
// A row that opens something (onOpen or `to`) is one big button; a small arrow at the end says so.
import { Fragment, type ReactNode } from 'react';
import type { Part, Tone } from '@/lib/lines';
import type { PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';
import Icon, { type IconName } from './Icon';
import PageLink from './PageLink';

export interface RowProps {
  title: ReactNode;
  amount?: ReactNode;
  tone?: Tone;
  /** The line below, piece by piece; empty pieces are left out. */
  parts?: Part[];
  icon?: IconName;
  iconTone?: '' | 'bad' | 'warn';
  onOpen?: () => void;
  to?: PageName;
  query?: string;
  /** Buttons, below the text. */
  children?: ReactNode;
  /** For the browser tests: data={{ 'data-mill': id }}. */
  data?: Record<`data-${string}`, string>;
}

export function Row({ title, amount, tone, parts = [], icon, iconTone = '', onOpen, to, query, children, data }: RowProps) {
  const opens = !!onOpen || !!to;
  const inside = (
    <>
      {icon && <Icon name={icon} className={iconTone} />}
      <span className="rm">
        <span className="rl"><span className="rt">{title}</span>{amount != null && <span className={`ra ${tone ?? ''}`}>{amount}</span>}</span>
        <Parts parts={parts} />
        {children && <span className="btns">{children}</span>}
      </span>
      {opens && <Icon name="chev" className="chev" />}
    </>
  );
  if (to) return <PageLink to={to} query={query} className="row" {...data}>{inside}</PageLink>;
  return onOpen ? <button className="row" onClick={onOpen} {...data}>{inside}</button> : <div className={children ? 'row top0' : 'row'} {...data}>{inside}</div>;
}

/** "24 Des 14.05 · Haurgeulis · Belum dibayar" */
export function Parts({ parts }: { parts: Part[] }) {
  const shown = parts.filter((p): p is Exclude<Part, false | null | undefined | ''> => !!p);
  if (!shown.length) return null;
  return (
    <span className="rs">
      {shown.map((p, i) => <Fragment key={i}>{i > 0 && ' · '}{typeof p === 'string' ? p : <span className={p.tone}>{p.text}</span>}</Fragment>)}
    </span>
  );
}

/** The bar that says there is no signal, or that records still wait to be sent. */
export function useWaiting(r: { _pending?: boolean }): Part {
  const { t } = useApp();
  return r._pending && { text: t('pending'), tone: 'wrn' };
}
