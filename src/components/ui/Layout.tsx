'use client';

// The frame around a screen: headings, the back arrow, tabs. The phone and web designs have their own look for each.
import type { ReactNode } from 'react';
import { useApp, useBase } from '@/lib/store';
import { goBack } from '@/lib/actions';
import Icon from './Icon';

/** A heading above a part of a screen, with an optional button or note on its right. `top` is the space above it on the web. */
export function Heading({ children, extra, top = 40 }: { children: ReactNode; extra?: ReactNode; top?: number }) {
  const { S } = useBase();
  if (S.mode === 'phone') return <h2 className="sec">{children}{extra}</h2>;
  return <div className="wsec" style={{ marginTop: top }}><span>{children}</span>{extra}</div>;
}

/** Tabs or a choice of a few. `attr` names each button for the browser tests: attr="book" gives data-book="exp". */
export function Tabs<K extends string>({ items, value, onPick, attr, className = 'seg', style }: {
  items: readonly (readonly [K, ReactNode])[]; value: K; onPick: (k: K) => void; attr: string; className?: string; style?: React.CSSProperties;
}) {
  return (
    <div className={className} role="group" style={style}>
      {items.map(([k, label]) => <button key={k} {...{ [`data-${attr}`]: k }} aria-pressed={value === k} onClick={() => onPick(k)}>{label}</button>)}
    </div>
  );
}

/** The crumb line at the top of every web screen. */
export function WebBar({ children }: { children: ReactNode }) {
  const { t } = useBase();
  return <div className="wbar"><span className="crumb">Giling / <b>{children}</b></span><span className="sp" /><span className="lab">{t('keys')}</span></div>;
}

/**
 * A screen that both designs share (payments, history, books, oversight, permits): on the phone with a back arrow,
 * on the web with the crumb line and a narrower column (`wide` leaves the column out).
 */
export function SharedScreen({ title, sub, wide = false, children }: { title: string; sub: string; wide?: boolean; children: ReactNode }) {
  const { S, isId } = useApp();
  if (S.mode === 'phone') {
    return (
      <>
        <div className="ptop dhd"><button className="back" data-back onClick={goBack} aria-label={isId ? 'Kembali' : 'Back'}><Icon name="back" /></button></div>
        <h1 className="ttl">{title}</h1><p className="lab" style={{ fontSize: 16 }}>{sub}</p>
        {children}
        <div style={{ height: 24 }} />
      </>
    );
  }
  return (
    <>
      <WebBar>{title}</WebBar>
      <div className="wh"><div><h1>{title}</h1><p>{sub}</p></div></div>
      {wide ? children : <div style={{ maxWidth: 860 }}>{children}</div>}
    </>
  );
}

/** A grey line for "nothing here yet". */
export const Empty = ({ children, pad = 14 }: { children: ReactNode; pad?: number }) => <p className="lab" style={{ padding: `${pad}px 0` }}>{children}</p>;
