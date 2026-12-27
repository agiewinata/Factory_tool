'use client';

// Correct the stock: what was there at the start, or the difference found at a recount.
import { useApp } from '@/lib/store';
import { adjustStock } from '@/lib/saves';
import { Field, Pick, SaveForm } from '@/components/ui/Form';
import Page from '@/components/ui/Page';
import { STOCK_ITEMS } from '@/components/shared/MillParts';

export default function StockPage() {
  const { V, t, isId } = useApp();
  return (
    <Page name="stock">
      <SaveForm name="adjust" plain onSave={adjustStock}>
        <p className="lab">{t('stockAdjS')}</p>
        <Pick name="mill_id" label={t('mills')} options={V.millsWhere('adjust').map((m) => [m.id, m.name] as const)} />
        <Pick name="item" label={isId ? 'Barang' : 'Item'} options={STOCK_ITEMS.map((k) => [k, t('items')[k]] as const)} />
        <Field name="kg" label="kg (+/−)" type="number" inputMode="decimal" step="any" required />
        <Field name="note" label={t('note')} maxLength={120} />
        <button className="pill o" type="submit">{t('saveSet')}</button>
      </SaveForm>
    </Page>
  );
}
