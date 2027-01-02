'use client';

// A field of a farmer. The day of the harvest and the size of it fill themselves in, until somebody types better numbers.
import { useState } from 'react';
import { addDays, DAYS_TO_HARVEST, KG_PER_HA } from '@/lib/model';
import { addPlanting } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import { Field, SaveForm, type Values } from '../ui/Form';

const MOST_NAMES = 500, VARIETIES = ['Ciherang', 'Inpari 32', 'Inpari 42', 'IR64', 'Mekongga', 'Pandan Wangi', 'Situ Bagendit'];
const EMPTY = { area: '', planted: '', harvest: '', kg: '' };

export default function PlantingForm() {
  const { V, data, t } = useApp();
  const [typed, setTyped] = useState(EMPTY);
  const area = Number(typed.area.replace(',', '.')), harvest = typed.harvest || (typed.planted ? addDays(typed.planted, DAYS_TO_HARVEST) : ''), kg = typed.kg || (area > 0 ? String(Math.round(area * KG_PER_HA)) : '');
  const on = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => { const { value } = e.currentTarget; setTyped((old) => ({ ...old, [key]: value })); };
  const save = async (v: Values) => { const how = await addPlanting(v); setTyped(EMPTY); return how; };
  return (
    <SaveForm name="planting" plain onSave={save}>
      <datalist id="dl-growers">{data.farmers.slice(0, MOST_NAMES).map((x) => <option key={x.id} value={x.name} />)}</datalist>
      <datalist id="dl-varieties">{VARIETIES.map((x) => <option key={x} value={x} />)}</datalist>
      <Field name="farmer" label={t('farmer')} required maxLength={80} list="dl-growers" autoComplete="off" />
      <div className="two">
        <Field name="area_ha" label={t('hvArea')} type="number" inputMode="decimal" step={0.01} required min={0.01} max={1000} onInput={on('area')} />
        <Field name="variety" label={<>{t('hvVariety')} <i>({t('optional')})</i></>} maxLength={40} list="dl-varieties" autoComplete="off" />
      </div>
      <Field name="planted_on" label={t('hvPlanted')} type="date" required min={addDays(V.day, -300)} max={addDays(V.day, 60)} onInput={on('planted')} />
      <div className="two">
        <Field key={`h${typed.harvest ? '' : harvest}`} name="harvest_on" label={t('hvHarvest')} type="date" required value={harvest} onInput={on('harvest')} />
        <Field key={`k${typed.kg ? '' : kg}`} name="expected_kg" label={t('hvKg')} type="number" required min={1} max={20000000} value={kg} onInput={on('kg')} />
      </div>
      <p className="lab">{t('hvHint')}</p>
      <button className="pill k" type="submit">{t('save')}</button>
    </SaveForm>
  );
}
