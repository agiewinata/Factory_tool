'use client';

// Settings of every mill (size, costs, prices, place on the map), and the form that adds one.
import { useApp } from '@/lib/store';
import { addMill, saveMill } from '@/lib/saves';
import type { Mill } from '@/lib/types';
import { Field, SaveForm } from '@/components/ui/Form';
import Page from '@/components/ui/Page';

/** A number box that also takes decimals. */
const decimal = { type: 'number', inputMode: 'decimal', step: 'any' } as const;

export default function MillsPage() {
  const { V } = useApp();
  return (
    <Page name="mills">
      {V.mills.map((m) => <MillSettings key={m.id} mill={m} />)}
      <AddMill />
    </Page>
  );
}

function MillSettings({ mill: m }: { mill: Mill }) {
  const { t } = useApp();
  return (
    <SaveForm name="mill" data={{ 'data-id': m.id }} onSave={(v) => saveMill(m.id, v)}>
      <h2 className="sec">{m.name}</h2>
      <Field name="name" label={t('millName')} value={m.name} required maxLength={80} />
      <Field name="capacity_t_day" label={t('capT')} value={m.capacity_t_day} {...decimal} required min="0.1" />
      <Field name="milling_cost_per_kg" label={t('millCost')} value={m.milling_cost_per_kg} {...decimal} required min="0" />
      <Field name="byproduct_per_kg" label={t('bypKg')} value={m.byproduct_per_kg} {...decimal} required min="0" />
      <Field name="hpp_per_kg" label={t('hppKg')} value={m.hpp_per_kg} {...decimal} required min="1" />
      <Field name="het_per_kg" label={t('hetKg')} value={m.het_per_kg} {...decimal} required min="1" />
      <div className="two">
        <Field name="lat" label={t('lat')} value={m.lat} {...decimal} min="-90" max="90" />
        <Field name="lon" label={t('lon')} value={m.lon} {...decimal} min="-180" max="180" />
      </div>
      <p className="lab">{t('locHint')}</p>
      <button className="pill k" type="submit">{t('saveSet')}</button>
    </SaveForm>
  );
}

/** Add a mill to this company. */
function AddMill() {
  const { t } = useApp();
  return (
    <SaveForm name="addmill" onSave={addMill}>
      <h2 className="sec">{t('addMill')}</h2>
      <Field name="name" label={t('millName')} required maxLength={80} />
      <Field name="capacity_t_day" label={t('capT')} value={50} {...decimal} required min="0.1" />
      <button className="pill o" type="submit">{t('create')}</button>
    </SaveForm>
  );
}
