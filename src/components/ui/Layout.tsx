'use client';

// The parts that every page is built from. How they look is in app/styles/lists.css.
import type { ReactNode } from 'react';
import type { Tone } from '@/lib/lines';
import Icon, { type IconName } from './Icon';

/** A part of a page with its heading, and a link or button on the right of it. */
export function Section({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return <section className="sec"><header><h2>{title}</h2>{action}</header>{children}</section>;
}
export const Rows = ({ children }: { children: ReactNode }) => <div className="rows">{children}</div>;
/** A line for "nothing here yet": it says what to do about it. */
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const Hint = ({ children }: { children: ReactNode }) => <p className="hint">{children}</p>;

/** The number a page is about, with what it is above it. */
export function Lead({ label, value, tone = '', note, id }: { label: ReactNode; value: ReactNode; tone?: Tone; note?: ReactNode; id?: string }) {
  return <div className="lead"><span>{label}</span><b className={tone} id={id}>{value}</b>{note && <small>{note}</small>}</div>;
}

export interface FactRow { label: ReactNode; value: ReactNode; tone?: Tone; note?: ReactNode; sum?: boolean; id?: string }
/** Facts below each other: what it is, and the number right next to it. */
export function Facts({ rows }: { rows: (FactRow | false | null | undefined)[] }) {
  return (
    <dl className="facts">
      {rows.filter((r): r is FactRow => !!r).map((r, i) => (
        <div key={i} className={r.sum ? 'sum' : undefined}><dt>{r.label}</dt><dd className={r.tone} id={r.id}>{r.value}{r.note && <small>{r.note}</small>}</dd></div>
      ))}
    </dl>
  );
}

/** Something to know before going on, in a soft box. */
export function Note({ tone = '', icon, children }: { tone?: '' | 'warn' | 'bad' | 'good'; icon?: IconName; children: ReactNode }) {
  return <div className={`note ${tone}`}>{icon && <Icon name={icon} />}<div>{children}</div></div>;
}

/** A choice of a few. `attr` names each button for the browser tests: attr="hkind" gives data-hkind="sales". */
export function Tabs<K extends string>({ items, value, onPick, attr, even = false, label }: {
  items: readonly (readonly [K, ReactNode])[]; value: K; onPick: (k: K) => void; attr: string; even?: boolean; label?: string;
}) {
  return (
    <div className={even ? 'tabs even' : 'tabs'} role="group" aria-label={label}>
      {items.map(([k, words]) => <button key={k} type="button" {...{ [`data-${attr}`]: k }} aria-pressed={value === k} onClick={() => onPick(k)}>{words}</button>)}
    </div>
  );
}
