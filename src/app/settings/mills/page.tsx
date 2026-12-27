'use client';

// Settings of every mill: its name and size, what milling costs, the government prices, and its place on the map.
import { useState } from 'react';
import { Decimal, Field, SaveForm } from '@/components/ui/Form';
import Icon from '@/components/ui/Icon';
import { MoneyField } from '@/components/ui/Money';
import { Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm, toast } from '@/lib/actions';
import { saveMill } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import type { Mill } from '@/lib/types';

export default function MillsPage() {
  const { V, t } = useApp();
  return (
    <Page name="mills" actions={<button className="btn" data-newmill onClick={() => openForm('newmill')}><Icon name="plus" />{t('addMill')}</button>}>
      {V.mills.map((m) => <Section key={m.id} title={m.name}><MillSettings mill={m} /></Section>)}
    </Page>
  );
}

function MillSettings({ mill: m }: { mill: Mill }) {
  const { t } = useApp();
  return (
    <SaveForm name="mill" data={{ 'data-id': m.id }} onSave={(v) => saveMill(m.id, v)}>
      <Field name="name" label={t('millName')} value={m.name} required maxLength={80} />
      <Decimal name="capacity_t_day" label={t('capT')} value={m.capacity_t_day} required min={0.1} />
      <MoneyField name="milling_cost_per_kg" label={t('millCost')} value={m.milling_cost_per_kg} required hint={t('millCostS')} />
      <MoneyField name="byproduct_per_kg" label={t('bypKg')} value={m.byproduct_per_kg} required hint={t('bypKgS')} />
      <MoneyField name="hpp_per_kg" label={t('hppKg')} value={m.hpp_per_kg} required hint={t('hppKgS')} />
      <MoneyField name="het_per_kg" label={t('hetKg')} value={m.het_per_kg} required hint={t('hetKgS')} />
      <Place mill={m} />
    </SaveForm>
  );
}

/** Where the mill is, for the weather: from this phone, or typed by hand. */
function Place({ mill: m }: { mill: Mill }) {
  const { t } = useApp();
  const [at, setAt] = useState({ lat: m.lat, lon: m.lon });
  const here = () => navigator.geolocation?.getCurrentPosition(
    ({ coords }) => setAt({ lat: +coords.latitude.toFixed(4), lon: +coords.longitude.toFixed(4) }), () => toast(t('placeNo')), { timeout: 15000 },
  );
  const known = at.lat != null && at.lon != null;
  return (
    <div className="stack">
      <p><b>{t('placeL')}</b><br /><span className="lab">{known ? t('placeKnown') : t('placeNone')}</span></p>
      <button className="btn" type="button" data-here onClick={here}><Icon name="place" />{t('placeHere')}</button>
      <details key={`${at.lat},${at.lon}`}>
        <summary className="link">{t('placeTyped')}</summary>
        <div className="pair">
          <Decimal name="lat" label={t('lat')} value={at.lat} min={-90} max={90} />
          <Decimal name="lon" label={t('lon')} value={at.lon} min={-180} max={180} />
        </div>
      </details>
    </div>
  );
}
