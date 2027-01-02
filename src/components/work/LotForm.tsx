'use client';

// Somebody brings their paddy to be milled: whose it is and how much, from the scale or typed.
import { useState } from 'react';
import { OWNER_KINDS } from '@/lib/model';
import { takeLot } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import ScalePick, { useScale, type Weighing } from '../shared/ScalePick';
import { Field, Pick, SaveForm, type Values } from '../ui/Form';

const MOST_NAMES = 500;

export default function LotForm() {
  const { data, t, f } = useApp(), hasScale = useScale();
  const [weight, setWeight] = useState<Weighing | null>(null), [name, setName] = useState('');
  const owners = data.tollOwners.filter((o) => !o.deleted_at), isNew = !!name.trim() && !owners.some((o) => o.name.toLowerCase() === name.trim().toLowerCase());
  const save = async (v: Values) => { const how = await takeLot(v, weight); setWeight(null); setName(''); return how; };
  return (
    <SaveForm name="lot" plain onSave={save}>
      <datalist id="dl-owners">{owners.slice(0, MOST_NAMES).map((o) => <option key={o.id} value={o.name} />)}</datalist>
      <Field name="owner" label={t('tollOwner')} required maxLength={80} list="dl-owners" autoComplete="off" onInput={(e) => setName(e.currentTarget.value)} />
      {isNew && <Pick name="kind" label={t('ownerKind')} options={OWNER_KINDS.map((k) => [k, t('ownerKinds')[k]] as const)} />}
      {hasScale && !weight && <ScalePick onWeight={setWeight} />}
      {weight
        ? <div className="lines weighed"><div><span>{t('scaleNet')}<small>{t('weighedScale')}</small></span><b>{f.kilos(weight.kg)}</b></div><button type="button" className="swap" onClick={() => setWeight(null)}>{t('scaleAgain')}</button></div>
        : <Field name="paddy_kg" label={`${t('lotIn')} (kg)`} type="number" inputMode="decimal" step="any" required min={1} max={200000} />}
      <div className="two">
        <Field name="moisture_pct" label={t('moistL')} type="number" inputMode="decimal" step="any" min={0} max={40} />
        <Field name="sacks" label={t('sacksL')} type="number" min={1} max={10000} />
      </div>
      <Field name="doc_no" label={t('docL')} maxLength={60} />
      <Field name="note" label={t('note')} maxLength={200} />
      <button className="pill k" type="submit">{t('tollSave')}</button>
    </SaveForm>
  );
}
