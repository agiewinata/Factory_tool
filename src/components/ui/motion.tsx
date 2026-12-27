'use client';

// The small movements of the design: bars that grow in and digits that roll.
import { useEffect, useState, type CSSProperties } from 'react';

/** True when the phone is set to show less movement. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** False on the first draw and true right after, so a style that depends on it slides from its start to its end. */
export function useGrown() {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    let b = 0;
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setGrown(true)); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, []);
  return grown;
}

/** A bar whose width grows to `w` percent. Its look comes from the class or its parent. */
export function Bar({ w, as: Tag = 'i', className, style }: { w: number; as?: 'i' | 'span'; className?: string; style?: CSSProperties }) {
  const grown = useGrown();
  return <Tag className={className} style={{ ...style, width: grown ? `${w}%` : undefined }} />;
}

const DIGITS = '0123456789'.split('');
/** Digits that roll to their new value: <Roll text="1,9 t" id="ph-r" />. */
export function Roll({ text, id, className, style }: { text: string; id?: string; className?: string; style?: CSSProperties }) {
  const grown = useGrown();
  if (calm()) return <b id={id} className={className} style={style} aria-label={text}>{text}</b>;
  return (
    <b id={id} className={`${className ? className + ' ' : ''}rl`} style={style} aria-label={text}>
      {[...text].map((c, k) => (/\d/.test(c) ? (
        <span key={`${k}d`} className="rd" aria-hidden="true">
          <span style={{ transform: `translateY(${grown ? -Number(c) * 10 : 0}%)` }}>{DIGITS.map((d) => <i key={d}>{d}</i>)}</span>
        </span>
      ) : <span key={`${k}c`} className="rc" aria-hidden="true">{c}</span>))}
    </b>
  );
}
