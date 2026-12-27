'use client';

// The trucks waiting at the gate: how many, a small road with trucks, and a row for each one.
import type { CSSProperties } from 'react';
import { useApp } from '@/lib/store';
import { weighTruck } from '@/lib/actions';
import { clock, type GateRow } from '@/lib/model';
import { HideButton, Waiting } from '../ui/Row';

export default function Gate() {
  const { V, t } = useApp();
  const trucks = V.gate, n = trucks.length;
  return (
    <>
      <div className="e-hd"><span className="e-big">{n ? t('gateN')(n) : t('gateNone')}</span>{n > 0 && <span className="lab">{t('longest')(trucks[0].waitMin)}</span>}</div>
      <div className="e-road" aria-hidden="true">
        <span className="e-gate" />
        {trucks.slice(0, 8).map((v, i) => (
          <span key={v.id} className="e-trk" style={{ '--i': i } as CSSProperties}>
            <svg viewBox="0 0 46 28"><path d="M2 4h24v16H2zM26 9h10l7 7v4H26" /><circle cx="10" cy="23" r="3.5" /><circle cx="34" cy="23" r="3.5" /></svg>
          </span>
        ))}
      </div>
      <div className="e-q">
        {V.snaps.map((s) => <span key={s.id}>{s.name} <b style={{ color: 'var(--ink)', fontWeight: 500 }}>{trucks.filter((v) => v.mill_id === s.id).length}</b></span>)}
        <span>{t('gate')}</span>
      </div>
      {trucks.map((v) => <TruckRow key={v.id} v={v} />)}
    </>
  );
}

/** One waiting truck: weigh it (buy its paddy), or delete it when it has left. */
function TruckRow({ v }: { v: GateRow }) {
  const { V, t, isId } = useApp();
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{v.plate}</div>
        <div className="s">{`${V.snapOf(v.mill_id)?.name || ''} · ${clock(v.arrived_at)} · ${v.waitMin} ${isId ? 'menit' : 'min'}`}<Waiting r={v} /></div>
      </div>
      {!v._pending && V.canAt(v.mill_id, 'buy') && (
        <><button className="swap" data-weigh={v.id} onClick={() => weighTruck(v.id)}>{t('aBuy')}</button><HideButton table="gate_visits" id={v.id} /></>
      )}
    </div>
  );
}
