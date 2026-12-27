'use client';

// The cards of the mills that you swipe through, with a dot for each below them. Only for people with more than one mill.
import { useRef, useState } from 'react';
import type { MillSnapshot } from '@/lib/model';
import { useApp } from '@/lib/store';
import PageLink from '../ui/PageLink';
import { MillState } from '../shared/MillState';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function MillCards() {
  const { V, t } = useApp();
  const row = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const [front, setFront] = useState(0); // the card nearest to the left edge

  /** How far to scroll so that this card stands at the left edge. */
  const leftOf = (card: HTMLElement) => card.offsetLeft - row.current!.offsetLeft - 20;
  const findFront = () => {
    if (!row.current) return;
    const { scrollLeft, scrollWidth, clientWidth, children } = row.current;
    const far = ([...children] as HTMLElement[]).map((card) => Math.abs(leftOf(card) - scrollLeft));
    // At the far end the last card counts, also when it cannot reach the left edge.
    setFront(scrollLeft + clientWidth >= scrollWidth - 4 ? far.length - 1 : far.indexOf(Math.min(...far)));
  };
  const onScroll = () => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(findFront); };
  const show = (i: number) => {
    row.current!.scrollTo({ left: leftOf(row.current!.children[i] as HTMLElement), behavior: calm() ? 'auto' : 'smooth' });
  };

  return (
    <>
      <div className="car" id="car" ref={row} onScroll={onScroll} aria-label={t('mills')}>{V.snaps.map((s) => <Card key={s.id} s={s} />)}</div>
      <div className="cdots" role="group" aria-label={t('mills')}>
        {V.snaps.map((s, i) => <button key={s.id} data-cdot={i} aria-label={s.name} aria-pressed={i === front} onClick={() => show(i)} />)}
      </div>
    </>
  );
}

/** One mill: rice so far today, what it earns, and whether something needs a look. */
function Card({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp();
  return (
    <PageLink to="mill" query={`?id=${s.id}`} className="mc" data-mill={s.id}>
      <b>{s.name}</b>
      <strong>{f.kg(s.riceKg)} {t('items').rice.toLowerCase()}</strong>
      <span>{V.money && s.profitToday != null ? `${t('profitW')} ${f.jt(s.profitToday)}` : `${t('yield')} ${f.pct(s.yieldToday ?? s.terms.yield)}`}</span>
      <MillState s={s} />
    </PageLink>
  );
}
