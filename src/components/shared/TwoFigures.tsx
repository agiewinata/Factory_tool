'use client';

// Two big numbers next to each other, at the top of every tab of the oversight screen.
import type { ReactNode } from 'react';

export interface Figure { label: string; value: ReactNode; note: string; color?: '' | 'neg' | 'wrn' }

export default function TwoFigures({ figures }: { figures: [Figure, Figure] }) {
  return (
    <div className="duo owed">
      {figures.map((x) => (
        <div key={x.label}><span className="lab">{x.label}</span><b className={x.color}>{x.value}</b><small className="lab">{x.note}</small></div>
      ))}
    </div>
  );
}
