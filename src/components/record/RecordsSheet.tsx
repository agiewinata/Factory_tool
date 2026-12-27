'use client';

// The few records that a warning is about, to open one by one.
import { findRecord } from '@/lib/lines';
import { useApp, type SheetContent } from '@/lib/store';
import { RecordRow } from '../shared/Records';
import { Rows } from '../ui/Layout';
import SheetHead from './SheetHead';

export default function RecordsSheet({ title, rows }: Extract<SheetContent, { kind: 'records' }>) {
  const { data } = useApp();
  const there = rows.flatMap(({ table, id }) => { const r = findRecord(data, table, id); return r ? [{ table, r }] : []; });
  return <><SheetHead title={title} /><div className="sbody"><Rows>{there.map(({ table, r }) => <RecordRow key={r.id} table={table} r={r} kind />)}</Rows></div></>;
}
