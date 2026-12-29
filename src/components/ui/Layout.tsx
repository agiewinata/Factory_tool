'use client';

// Pieces of a page: headings, tabs, and the line for "nothing here yet". The top of a page is in Page.tsx.
import type { ReactNode } from 'react';
import { useBase } from '@/lib/store';

/** A heading above a part of a screen, with an optional button or note on its right. `top` is the space above it on the web. */
export function Heading({ children, extra, top = 40 }: { children: ReactNode; extra?: ReactNode; top?: number }) {
  const { S } = useBase();
  if (S.mode === 'phone') return <h2 className="sec">{children}{extra}</h2>;
  return <div className="wsec" style={{ marginTop: top }}><span>{children}</span>{extra}</div>;
}

/** Tabs or a choice of a few. `attr` names each button for the browser tests: attr="hkind" gives data-hkind="sales". */
export function Tabs<K extends string>({ items, value, onPick, attr, className = 'seg', style }: {
  items: readonly (readonly [K, ReactNode])[]; value: K; onPick: (k: K) => void; attr: string; className?: string; style?: React.CSSProperties;
}) {
  return (
    <div className={className} role="group" style={style}>
      {items.map(([k, label]) => <button key={k} {...{ [`data-${attr}`]: k }} aria-pressed={value === k} onClick={() => onPick(k)}>{label}</button>)}
    </div>
  );
}

/** A grey line for "nothing here yet". */
export const Empty = ({ children, pad = 14 }: { children: ReactNode; pad?: number }) => <p className="lab" style={{ padding: `${pad}px 0` }}>{children}</p>;
