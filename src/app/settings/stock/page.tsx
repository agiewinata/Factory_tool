'use client';

// Counting the warehouse: type what is really there, and the difference with the records is worked out. Also for the stock on the first day.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import { countStock } from '@/lib/saves';
import type { Item } from '@/lib/types';
import { Field, Pick, SaveForm } from '@/components/ui/Form';
import Page from '@/components/ui/Page';
import { STOCK_ITEMS } from '@/components/shared/MillParts';

export default function StockPage() {
  const { V, t, f, isId } = useApp();
  const [item, setItem] = useState<Item>(STOCK_ITEMS[0]);
  const [typed, setTyped] = useState('');
  const known = Math.round((V.snap.stock[item]) * 10) / 10, diff = Number(typed) - known;
  return (
    <Page name="stock">
      <SaveForm name="adjust" plain onSave={async (v) => { const how = await countStock(v); setTyped(''); return how; }}>
        <Pick name="item" label={isId ? 'Barang' : 'Item'} value={item} options={STOCK_ITEMS.map((k) => [k, t('items')[k]] as const)} onChange={(e) => setItem(e.target.value as Item)} />
        <Field name="kg" label={t('stockThere')} type="number" inputMode="decimal" min={0} step="any" required onChange={(e) => setTyped(e.target.value)} />
        <p className="lab" data-known style={{ margin: '-4px 0 14px' }}>
          {t('stockKnown')(f.kilos(known))}{typed && <><br />{t('stockDiff')(`${diff < 0 ? '−' : '+'}${f.kilos(Math.abs(Math.round(diff * 10) / 10))}`)}</>}
        </p>
        <Field name="note" label={t('note')} maxLength={120} />
        <button className="pill o" type="submit">{t('saveSet')}</button>
      </SaveForm>
    </Page>
  );
}
