'use client';

// The cards of the mills that you swipe through, with a dot for each below them.
import { useRef, useState } from 'react';
import type { MillSnapshot } from '@/lib/model';
import { useApp } from '@/lib/store';
import PageLink from '../ui/PageLink';
import { Bar, Roll, calm } from '../ui/motion';

export default function MillCards() {
  const { V, t } = useApp();
  const row = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const [front, setFront] = useState(0); // the card nearest to the left edge

  /** How far to scroll so that this card stands at the left edge. */
  const leftOf = (card: HTMLElement) => card.offsetLeft - row.current!.offsetLeft - 20;
  const findFront = () => {
    if (!row.current) return;
    const { scrollLeft, children } = row.current;
    const far = ([...children] as HTMLElement[]).map((card) => Math.abs(leftOf(card) - scrollLeft));
    setFront(far.indexOf(Math.min(...far)));
  };
  const onScroll = () => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(findFront); };
  const show = (i: number) => {
    row.current!.scrollTo({ left: leftOf(row.current!.children[i] as HTMLElement), behavior: calm() ? 'auto' : 'smooth' });
  };

  return (
    <>
      <div className="car" id="car" ref={row} onScroll={onScroll} aria-label={t('mills')}>
        {V.snaps.map((s, i) => <Card key={s.id} s={s} i={i} front={i === front} />)}
      </div>
      {V.snaps.length > 1 && (
        <div className="cdots" role="group" aria-label={t('mills')}>
          {V.snaps.map((s, i) => <button key={s.id} data-cdot={i} aria-label={s.name} aria-pressed={i === front} onClick={() => show(i)} />)}
        </div>
      )}
    </>
  );
}

/** One mill: rice so far today, what it earns per kilo, a line of the day by the hour and a bar towards its capacity. */
function Card({ s, i, front }: { s: MillSnapshot; i: number; front: boolean }) {
  const { V, t, f } = useApp();
  const st = V.status(s);
  return (
    <PageLink to="mill" query={`?id=${s.id}`} className={`mc st-${st}${front ? ' on' : ''}`} data-mill={s.id} data-ci={i}>
      <span className="ml">{s.name} · <span className={st === 'alert' ? 'neg' : ''}>{t(st)}</span></span>
      <Roll id={`mc-${i}`} className="mt" text={f.fmt(s.riceKg / 1000, 1) + ' t'} />
      <span className="ml">{t('of')} {f.fmt(s.cap, 0)} t{V.money && s.margin != null && <> · <span className={s.margin >= 0 ? 'pos' : 'neg'}>{f.sg(s.margin)}/kg</span></>}</span>
      <svg viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden="true"><path d={dayLine(s)} vectorEffect="non-scaling-stroke" /></svg>
      <span className="mf"><Bar w={Math.min(100, (s.riceKg / (s.cap * 1000)) * 100)} /></span>
    </PageLink>
  );
}

/** The rice of each hour as a line, 200 wide and 48 high. */
function dayLine(s: MillSnapshot) {
  const top = Math.max(s.cap * 1000, ...s.hours, 1);
  return s.hours.map((kg, hour) => `${hour ? 'L' : 'M'}${((hour / 23) * 200).toFixed(1)} ${(52 - (kg / top) * 48).toFixed(1)}`).join(' ');
}
