'use client';

// Records in a list. Every kind of record looks the same here, and a tap opens it (components/record/OpenRecord.tsx).
import { useState } from 'react';
import { openRecord } from '@/lib/actions';
import { lineOf, type AnyRecord, type LineTable } from '@/lib/lines';
import { clock } from '@/lib/model';
import { useApp, type OpenTable } from '@/lib/store';
import { Rows } from '../ui/Layout';
import { Row, useWaiting } from '../ui/Row';

/** Expenses and advances have a day of their own; everything else goes by when it was written down. */
const ownDay = (r: AnyRecord & { spent_on?: string; given_on?: string }) => String(r.spent_on ?? r.given_on ?? '').slice(0, 10);

interface Props { table: LineTable; r: AnyRecord; /** Only the time: the list is about one day. */ today?: boolean }
export function RecordRow({ table, r, today = false }: Props) {
  const app = useApp(), { V, f } = app;
  const { title, amount, tone, parts } = lineOf(app, table, r), day = ownDay(r);
  const when = today ? clock(r.created_at) : day ? f.dateShort(day) : f.when(r.created_at);
  const mill = V.snaps.length > 1 && r.mill_id && V.snapOf(r.mill_id)?.name;
  return (
    <Row
      title={title} amount={amount} tone={tone} parts={[when, mill, ...parts, useWaiting(r)]} data={{ 'data-row': `${table}:${r.id}` }}
      onOpen={table === 'gate_visits' ? undefined : () => openRecord(table as OpenTable, r.id)}
    />
  );
}

/** A list of records of one kind. A long one starts with its first rows and a button for more. */
export function RecordList({ table, rows, step = 20 }: { table: OpenTable; rows: AnyRecord[]; step?: number }) {
  const { t } = useApp();
  const [most, setMost] = useState(step);
  return (
    <>
      <Rows>{rows.slice(0, most).map((r) => <RecordRow key={r.id} table={table} r={r} />)}</Rows>
      {rows.length > most && <button className="link" data-morerows onClick={() => setMost(most + step * 2)}>{t('showMore')(rows.length - most)}</button>}
    </>
  );
}
