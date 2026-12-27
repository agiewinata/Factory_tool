'use client';

// Before cash goes out: does the box have that much, going by the records? It only asks; the money may still have come in without a record.
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import type { How, Id } from '@/lib/types';
import { Note } from '../ui/Layout';

export default function CashNote({ mill, amount, how }: { mill?: Id | null; amount: number; how: How | null }) {
  const { S, V, data, t } = useApp();
  const box = how === 'cash' && V.canSee('cashCount') && M.cashSince(data, mill || S.mill!, '9'); // '9' comes after every date
  return box && amount > box.expected && <Note tone="warn" icon="warning">{t('cashTooLow')}</Note>;
}
