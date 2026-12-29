'use client';

// The big card at the top of the phone: rice so far today, what it earns per kilo, a line of the day by the hour and a bar towards the capacity.
import type { MillSnapshot } from '@/lib/model';
import { useApp } from '@/lib/store';
import PageLink from '../ui/PageLink';
import { Bar, Roll } from '../ui/motion';

export default function MillCard() {
  const { V, t, f } = useApp(), { snap: s, status: st } = V;
  return (
    <PageLink to="mill" className={`mc on st-${st}`} style={{ marginTop: 18 }}>
      <span className="ml">{t('riceToday')} · <span className={st === 'alert' ? 'neg' : ''}>{t(st)}</span></span>
      <Roll id="ph-r" className="mt" text={`${f.fmt(s.riceKg / 1000, 1)} t`} />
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
