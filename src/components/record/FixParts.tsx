'use client';

// What the last step has extra when a saved record is put right: paid or not, and deleting it instead.
import { useApp, type FlowKind } from '@/lib/store';
import { closeSheet } from '@/lib/actions';
import type { StepProps } from '@/lib/flow';
import { hideRecord } from '@/lib/saves';
import type { How, Id } from '@/lib/types';

const TABLES = { truck: 'gate_visits', buy: 'paddy_purchases', mill: 'milling_runs', sell: 'sales' } as const;

export function DeleteWrong({ kind, id }: { kind: FlowKind; id: Id }) {
  const { t } = useApp();
  const remove = async () => { if (await hideRecord(TABLES[kind], id)) closeSheet(); };
  return <div style={{ textAlign: 'center', marginTop: 6 }}><button className="swap neg" data-hide={`${TABLES[kind]}:${id}`} onClick={remove}>{t('fixHide')}</button></div>;
}

/** Not paid yet, paid in cash, or paid by transfer. */
export function FixPaid({ flow, change }: Omit<StepProps, 's'>) {
  const { t } = useApp();
  if (!flow.wrong) return null;
  return (
    <label className="fld sm">
      <span>{t('fixPaid')}</span>
      <select data-fpaid value={flow.paid ?? ''} onChange={(e) => change({ paid: (e.target.value || null) as How | null })}>
        <option value="">{t('unpaidL')}</option><option value="cash">{t('paidCash')}</option><option value="transfer">{t('paidTransfer')}</option>
      </select>
    </label>
  );
}
