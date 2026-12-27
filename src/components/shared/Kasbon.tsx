'use client';

// What was lent to farmers and how it came back: in cash, by transfer, or taken off a purchase of paddy. Of one farmer, or of all of them.
import { openRecord } from '@/lib/actions';
import { useApp } from '@/lib/store';
import type { Id, Purchase } from '@/lib/types';
import { Row } from '../ui/Row';
import { LongList, RecordRow } from './Records';

export default function KasbonList({ farmer, step }: { farmer?: Id; step?: number }) {
  const { data } = useApp();
  const mine = <T extends { farmer_id: Id; deleted_at?: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at && (!farmer || r.farmer_id === farmer));
  const rows = [
    ...mine(data.advances).map((r) => ({ at: r.created_at, row: <RecordRow key={r.id} table="advances" r={r} own={!!farmer} /> })),
    ...mine(data.buys).filter((r) => Number(r.advance_rp)).map((r) => ({ at: r.created_at, row: <Kept key={r.id} r={r} own={!!farmer} /> })),
  ];
  return <LongList step={step} rows={rows.sort((a, b) => (a.at < b.at ? 1 : -1)).map((x) => x.row)} />;
}
/** The part of a purchase that was kept back. A tap opens the purchase. */
function Kept({ r, own }: { r: Purchase; own: boolean }) {
  const { V, t, f } = useApp(), what = t('advKept');
  return <Row title={own ? what : V.farmerName(r.farmer_id)} amount={`−${f.rp(Number(r.advance_rp))}`} tone="pos" parts={[f.when(r.created_at), !own && what.toLowerCase()]} data={{ 'data-kept': r.id }} onOpen={() => openRecord('paddy_purchases', r.id)} />;
}
