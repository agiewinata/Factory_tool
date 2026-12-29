'use client';

// The sky as a line drawing: sun or moon in gold, clouds in ink, and rain that falls.
import type { ReactNode } from 'react';
import type { Sky } from '@/lib/weather';

const Sun = ({ at = '24 24', r = 8 }: { at?: string; r?: number }) => {
  const [x, y] = at.split(' ').map(Number);
  return (
    <g className="gold">
      <circle cx={x} cy={y} r={r} />
      <g className="rays">{Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${x} ${y - r - 4}v-4`} transform={`rotate(${i * 45} ${x} ${y})`} />)}</g>
    </g>
  );
};
const Moon = <path className="gold" d="M29 11a14 14 0 1 0 9 22 12 12 0 0 1-9-22z" />;
const Cloud = <path className="cloud" d="M14 36h20a7 7 0 0 0 1-13.9A10 10 0 0 0 15.7 20 8 8 0 0 0 14 36z" />;
const drops = (d: string) => <g className="drops">{[17, 24, 31].map((x, i) => <path key={x} d={`M${x} ${d}`} style={{ animationDelay: `${i * 0.25}s` }} />)}</g>;

const SKIES: Record<Sky, ReactNode> = {
  sun: <Sun />,
  cloudy: <><Sun at="32 17" r={6} />{Cloud}</>,
  cloud: Cloud,
  fog: <>{Cloud}<path d="M12 41h24M17 45h14" /></>,
  rain: <g transform="translate(0 -5)">{Cloud}{drops('41v5')}</g>,
  storm: <g transform="translate(0 -5)">{Cloud}<path className="gold" d="M25 38l-4 7h6l-4 7" /></g>,
};
export default function SkyIcon({ sky, night = false }: { sky: Sky; night?: boolean }) {
  return <svg className="sky" viewBox="0 0 48 48" aria-hidden="true">{night && sky === 'sun' ? Moon : SKIES[sky]}</svg>;
}
