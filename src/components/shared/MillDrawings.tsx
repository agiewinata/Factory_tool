'use client';

// The two small drawings of a mill: the silo that fills up, and the way from truck to sack.
import { Fragment, type ReactNode } from 'react';
import { useApp } from '@/lib/store';
import type { Can, MillSnapshot } from '@/lib/model';
import { calm, useGrown } from '../ui/motion';

/** A silo filled with the paddy and rice in store. It is full at four days of milling. */
export function Silo({ s }: { s: MillSnapshot }) {
  const grown = useGrown();
  const full = Math.min(100, (s.stock.paddy + s.stock.rice) / Math.max(1, s.cap * 1000 * 4) * 100);
  const h = Math.round(Math.max(0, full) / 100 * 38);
  return (
    <svg className="silo" viewBox="0 0 40 52" aria-hidden="true">
      <rect x="7" y={48 - h} width="26" height={h} style={{ transform: grown ? 'scaleY(1)' : 'scaleY(0)' }} />
      <path d="M6 14 20 4l14 10v34H6z" /><path d="M6 14h28" />
    </svg>
  );
}

const Truck = <g className="ln"><path d="M12 30h22v-14H12zM34 20h8l6 6v4H34" /><circle cx="18" cy="33" r="3" /><circle cx="42" cy="33" r="3" /></g>;
const Store = <g className="ln"><path d="M16 14 30 6l14 8v30H16z" /><path d="M16 14h28" /></g>;
const Sack = <g className="ln"><path d="M24 12h12l-2 4c5 3 7 8 7 13a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8c0-5 2-10 7-13z" /></g>;
const LINE = 'M30 66 H350';

/** Today at a mill, from the truck at the gate to the rice that left, with the tonnes of what this person may see. Grains move along the line while it runs. */
export function FlowDrawing({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp();
  const moving = s.running && !calm();
  const huller = (
    <g className="ln">
      <path d="M14 10h32l-6 10H20z" />
      <circle className={moving ? 'spin' : ''} cx="25" cy="30" r="7" /><circle className={moving ? 'spin r' : ''} cx="35" cy="30" r="7" />
      <path d="M25 23v14M35 23v14" />
    </g>
  );
  const steps: [number, ReactNode, string, number, Can][] = [
    [30, Truck, t('intake'), s.paddyInKg, 'buysSee'],
    [110, Store, t('paddyStore'), s.stock.paddy, 'stock'],
    [190, huller, t('huller'), s.riceKg, 'stock'],
    [270, Store, t('store'), s.stock.rice, 'stock'],
    [350, Sack, t('ship'), s.shippedKg, 'money'],
  ];
  return (
    <svg className="flowsvg" viewBox="0 0 380 120" role="img" aria-label={s.name}>
      <path d={LINE} className="ln" strokeDasharray="1 5" />
      {moving && [0, 1, 2, 3, 4].map((k) => (
        <circle key={k} r="2.5" fill="var(--grain)"><animateMotion dur="4s" begin={`${-k * 0.8}s`} repeatCount="indefinite" path={LINE} /></circle>
      ))}
      {steps.map(([x, drawing, name, kg, what]) => (
        <Fragment key={x}>
          <g transform={`translate(${x - 30},4)`}>{drawing}</g>
          <circle cx={x} cy="66" r="3.5" fill="var(--bg)" stroke="var(--ink)" strokeWidth="1.3" />
          <text className="tx" x={x} y="90" textAnchor="middle">{name}</text>
          {V.canAt(s.id, what) && <text className="vx" x={x} y="110" textAnchor="middle">{f.tn(kg)}</text>}
        </Fragment>
      ))}
    </svg>
  );
}
