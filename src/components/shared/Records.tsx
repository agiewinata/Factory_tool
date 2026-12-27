'use client';

// Records in a list. Every kind of record looks the same here, and a tap opens it (components/record/OpenRecord.tsx).
import { useState, type ReactNode } from 'react';
import { openRecord } from '@/lib/actions';
import { lineOf, type AnyRecord, type LineTable } from '@/lib/lines';
import { clock } from '@/lib/model';
import { useApp, type OpenTable } from '@/lib/store';
import { Rows } from '../ui/Layout';
import { Row, useWaiting } from '../ui/Row';

/** Expenses and advances have a day of their own; everything else goes by when it was written down. */
const ownDay = (r: AnyRecord & { spent_on?: string; given_on?: string }) => String(r.spent_on ?? r.given_on ?? '').slice(0, 10);

interface Props {
  table: LineTable; r: AnyRecord;
  /** Only the time: the list is about one day. */
  today?: boolean;
  /** The list is about one person, so their name is left out and the row starts with what it was. */
  own?: boolean;
  /** Different kinds of records in one list: say which kind each is. */
  kind?: boolean;
}
export function RecordRow({ table, r, today = false, own = false, kind = false }: Props) {
  const app = useApp(), { V, t, f } = app;
  const { title, amount, tone, parts } = lineOf(app, table, r), day = ownDay(r);
  // An order goes by the day it has to be there, which is in its own line.
  const when = table === 'orders' ? '' : today ? clock(r.created_at) : day ? f.dateShort(day) : f.when(r.created_at);
  const mill = V.snaps.length > 1 && r.mill_id && V.snapOf(r.mill_id)?.name, [what, ...rest] = parts;
  return (
    <Row
      title={own && typeof what === 'string' ? <span className="first">{what}</span> : title} amount={amount} tone={tone}
      parts={[kind && t('recordT')[table as OpenTable], when, mill, ...(own ? rest : parts), useWaiting(r)]} data={{ 'data-row': `${table}:${r.id}` }}
      onOpen={table === 'gate_visits' ? undefined : () => openRecord(table as OpenTable, r.id)}
    />
  );
}

/** A list of records of one kind. */
export function RecordList({ table, rows, step, own }: { table: OpenTable; rows: AnyRecord[]; step?: number; own?: boolean }) {
  return <LongList step={step} rows={rows.map((r) => <RecordRow key={r.id} table={table} r={r} own={own} />)} />;
}
/** A long list starts with its first rows and a button for more. */
export function LongList({ rows, step = 20 }: { rows: ReactNode[]; step?: number }) {
  const { t } = useApp();
  const [most, setMost] = useState(step);
  return (
    <>
      <Rows>{rows.slice(0, most)}</Rows>
      {rows.length > most && <button className="link" data-morerows onClick={() => setMost(most + step * 2)}>{t('showMore')(rows.length - most)}</button>}
    </>
  );
}
