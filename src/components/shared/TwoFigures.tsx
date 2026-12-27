'use client';

// The two big numbers at the top of a page.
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
