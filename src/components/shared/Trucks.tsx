'use client';

// The trucks waiting at the gate, the longest first: weigh one (buy its paddy), or delete it when it has left.
import { weighTruck } from '@/lib/actions';
import type { GateRow } from '@/lib/model';
import { hideRecord } from '@/lib/saves';
import { useApp } from '@/lib/store';
import { Empty, Rows, Section } from '../ui/Layout';
import { Row, useWaiting } from '../ui/Row';

/** `always`: also shows when no truck waits, for the people at the gate. */
export default function Trucks({ always = false }: { always?: boolean }) {
  const { V, t } = useApp(), n = V.gate.length;
  if (!n && !always) return null;
  return <Section title={n ? t('gateN')(n) : t('gateT')}>{n ? <Rows>{V.gate.map((v) => <TruckRow key={v.id} v={v} />)}</Rows> : <Empty>{t('gateNone')}</Empty>}</Section>;
}

function TruckRow({ v }: { v: GateRow }) {
  const { V, t, f } = useApp();
  const mill = V.snaps.length > 1 && V.snapOf(v.mill_id)?.name;
  return (
    <Row title={v.plate} amount={f.waited(v.waitMin)} tone={v.waitMin >= 60 ? 'wrn' : ''} parts={[v.farmer_id && V.farmerName(v.farmer_id), mill, useWaiting(v)]} data={{ 'data-truck': v.id }}>
      {V.canAt(v.mill_id, 'buy') && (
        <><button className="btn" data-weigh={v.id} onClick={() => weighTruck(v.id)}>{t('weighBtn')}</button>
          {!v._pending && <button className="link" data-hide={`gate_visits:${v.id}`} onClick={() => hideRecord('gate_visits', v)}>{t('truckLeft')}</button>}</>
      )}
    </Row>
  );
}
