'use client';

// The dryer: what is in it now, with the sensor when there is one, a form for a new load, and how earlier loads came out.
import SensorLive from '@/components/work/SensorLive';
import TwoFigures from '@/components/shared/TwoFigures';
import { Field, Pick, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { HideButton, Waiting } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { finishLoad, startLoad } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import { useState } from 'react';

const MOST_DONE = 40, MONTH = 30 * 864e5;
const KILOS = { type: 'number', inputMode: 'decimal', step: 'any' } as const;

export default function DryingPage() {
  const { V, data, t, f } = useApp();
  const rows = M.dryRows(data, V.now), busy = rows.filter((d) => !d.done_at), done = rows.filter((d) => d.done_at), recent = done.filter((d) => V.now - Date.parse(d.done_at!) < MONTH);
  const kg = (list: M.DryRow[], key: 'wet_kg' | 'dry_kg') => list.reduce((a, d) => a + Number(d[key]), 0);
  const average = (key: 'wet_pct' | 'dry_pct') => f.pct(recent.reduce((a, d) => a + Number(d[key]) * Number(d.wet_kg), 0) / (kg(recent, 'wet_kg') || 1));
  return (
    <Page name="drying">
      <TwoFigures figures={[
        { label: t('dryNow'), value: f.tn(kg(busy, 'wet_kg')), note: t('dryNowN')(busy.length) },
        { label: t('dryDone30'), value: f.tn(kg(recent, 'dry_kg')), note: recent.length ? t('dryDoneS')(average('wet_pct'), average('dry_pct')) : '' },
      ]} />
      <Heading>{t('dryNow')}</Heading>
      {busy.map((d) => <BusyLoad key={d.id} d={d} />)}
      {!busy.length && <Empty>{t('dryNone')}</Empty>}
      {V.canSee('dryingAdd') && <><Heading>{t('dryAdd')}</Heading><LoadForm /></>}
      <Heading>{t('dryDoneT')}</Heading>
      {done.slice(0, MOST_DONE).map((d) => <DoneLoad key={d.id} d={d} />)}
      {!done.length && <Empty>{t('dryDoneNone')}</Empty>}
      <p className="e-note">{t('dryStock')}</p>
    </Page>
  );
}

const Whose = ({ d }: { d: M.DryRow }) => { const { t } = useApp(); return <>{d.who ? `${d.who} · ${t('qToll')}` : t('dryOwn')}</>; };

/** A load that is still drying, and the form for when it comes out. */
function BusyLoad({ d }: { d: M.DryRow }) {
  const { V, t, f } = useApp(), [open, setOpen] = useState(false), [pct, setPct] = useState('');
  const should = Number(pct) > 0 && Number(pct) <= Number(d.wet_pct) ? M.dryWeight(Number(d.wet_kg), Number(d.wet_pct), Number(pct)) : null;
  return (
    <div className="load" data-load={d.id}>
      <div className="row">
        <div className="main">
          <div className="t"><Whose d={d} /></div>
          <div className="s">{t('dryHows')[d.how]} · {t('sinceT')(f.when(d.created_at))} · {t('hoursN')(f.fmt(d.hours, d.hours < 10 ? 1 : 0))}<Waiting r={d} /></div>
        </div>
        <div className="r">{f.kilos(Number(d.wet_kg))}<small>{f.pct(Number(d.wet_pct))}</small></div>
        {V.canSee('hide') && !d._pending && <HideButton table="drying_loads" id={d.id} />}
      </div>
      {d.device_id && !d._pending && <SensorLive load={d} />}
      {V.canSee('dryingAdd') && !d._pending && !open && <button className="pill o sm" style={{ marginTop: 12 }} data-drydone={d.id} onClick={() => setOpen(true)}>{t('dryFinish')}</button>}
      {open && (
        <SaveForm name="dried" plain onSave={(v) => finishLoad(d, v)} style={{ marginTop: 16 }}>
          <div className="two">
            <Field name="dry_pct" label={t('dryPct')} {...KILOS} required min={5} max={Number(d.wet_pct)} onInput={(e) => setPct(e.currentTarget.value)} />
            <Field name="dry_kg" label={t('dryKg')} {...KILOS} required min={1} max={Number(d.wet_kg)} />
          </div>
          {should != null && <p className="lab" style={{ margin: '-4px 0 14px' }}>{t('dryShould')(f.kilos(Math.round(should)))}</p>}
          <FuelPick />
          <button className="pill k" type="submit">{t('save')}</button>
        </SaveForm>
      )}
    </div>
  );
}
function FuelPick() {
  const { t } = useApp(), [fuel, setFuel] = useState('');
  return (
    <div className="two">
      <Pick name="fuel" label={t('fuelL')} value={fuel} options={[['', t('fuelNone')], ...M.FUELS.map((k) => [k, t('fuels')[k]] as const)]} onChange={(e) => setFuel(e.target.value)} />
      {fuel && <Field name="fuel_amount" label={t('fuelHowMuch')} {...KILOS} required min={0} max={100000} />}
    </div>
  );
}

function DoneLoad({ d }: { d: M.DryRow }) {
  const { V, t, f } = useApp();
  return (
    <div className="row" data-load={d.id}>
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{f.pct(Number(d.wet_pct))} → {f.pct(Number(d.dry_pct))}</div>
        <div className="s">{f.when(d.done_at!)} · <Whose d={d} /> · {t('hoursN')(f.fmt(d.hours, 1))}{d.fuelPerTon != null && ` · ${t('fuelPerTon')(f.fmt(d.fuelPerTon, d.fuelPerTon < 20 ? 1 : 0), t('fuelUnits')[d.fuel!])}`}{d.lossy && <span className="neg">· {t('dryLost')(f.kilos(d.lostKg))}</span>}</div>
      </div>
      <div className="r">{f.kilos(Number(d.dry_kg))}<small>{f.kilos(Number(d.wet_kg))}</small></div>
      {V.canSee('hide') && !d._pending && <HideButton table="drying_loads" id={d.id} />}
    </div>
  );
}

function LoadForm() {
  const { V, data, t, f } = useApp();
  const lots = V.lots.filter((l) => l.left.paddy > 0 && l.state !== 'done' && !l._pending), sensors = data.devices.filter((d) => d.kind === 'dryer' && !d.deleted_at);
  return (
    <SaveForm name="load" plain onSave={startLoad}>
      <Pick name="how" label={t('dryHow')} options={Object.entries(t('dryHows'))} />
      {lots.length > 0 && <Pick name="lot_id" label={t('dryWhose')} options={[['', t('dryOwn')], ...lots.map((l) => [l.id, `${l.who}, ${f.kilos(l.left.paddy)}`] as const)]} />}
      <div className="two">
        <Field name="wet_kg" label={t('wetKg')} {...KILOS} required min={1} max={200000} />
        <Field name="wet_pct" label={t('wetPct')} {...KILOS} required min={8} max={45} />
      </div>
      {sensors.length > 0 && <Pick name="device_id" label={t('drySensor')} value={sensors[0].id} options={[...sensors.map((d) => [d.id, d.name] as const), ['', t('dryNoSensor')]]} />}
      <Field name="note" label={t('note')} maxLength={200} />
      <button className="pill k" type="submit">{t('dryStart')}</button>
    </SaveForm>
  );
}
