'use client';

// Correct the stock: what was there at the start, or the difference found at a recount.
import { useApp } from '@/lib/store';
import { adjustStock } from '@/lib/saves';
import type { Mill } from '@/lib/types';
import { Field, Pick, SaveForm } from '../../ui/Form';
import { STOCK_ITEMS } from '../MillParts';

/** `mills`: the ones where this person may correct the stock. */
export default function StockAdjust({ mills }: { mills: Mill[] }) {
  const { t, isId } = useApp();
  return (
    <SaveForm name="adjust" onSave={adjustStock}>
      <h2 className="sec">{t('stockAdj')}</h2>
      <p className="lab">{t('stockAdjS')}</p>
      <Pick name="mill_id" label={t('mills')} options={mills.map((m) => [m.id, m.name] as const)} />
      <Pick name="item" label={isId ? 'Barang' : 'Item'} options={STOCK_ITEMS.map((k) => [k, t('items')[k]] as const)} />
      <Field name="kg" label="kg (+/−)" type="number" inputMode="decimal" step="any" required />
      <Field name="note" label={t('note')} maxLength={120} />
      <button className="pill o" type="submit">{t('saveSet')}</button>
    </SaveForm>
  );
}
