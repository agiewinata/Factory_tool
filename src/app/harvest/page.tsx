'use client';

// The harvest calendar: who to call now, how much paddy comes in which week, and every field that is still to be harvested.
import PlantingForm from '@/components/work/PlantingForm';
import TwoFigures from '@/components/shared/TwoFigures';
import { Field, SaveForm } from '@/components/ui/Form';
import Icon from '@/components/ui/Icon';
import { Empty, Heading } from '@/components/ui/Layout';
import { Bar } from '@/components/ui/motion';
import Page from '@/components/ui/Page';
import { HideButton, Waiting } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { waLink } from '@/lib/receipt';
import { markCalled, markHarvested, moveHarvest } from '@/lib/saves-work';
import { useApp } from '@/lib/store';

const MOST_ROWS = 100;

export default function HarvestPage() {
  const { V, data, t, f } = useApp();
  const rows = M.plantingRows(data, V.now), calls = rows.filter((r) => r.call), weeks = M.harvestWeeks(rows, V.now), need = M.weeklyNeed(data, V.mill.id, V.now), soon = weeks.slice(0, 4).reduce((a, w) => a + w.kg, 0);
  return (
    <Page name="harvest">
      <TwoFigures figures={[
        { label: t('hvSoon'), value: f.tn(soon), note: need ? t('hvNeed')(f.tn(need)) : '' },
        { label: t('hvCall'), value: calls.length, color: calls.length ? 'wrn' : '', note: t('hvCallS') },
      ]} />
      <Heading>{t('hvCallT')}</Heading>
      {calls.map((r) => <FieldLine key={r.id} r={r} call />)}
      {!calls.length && <Empty>{t('hvCallNone')}</Empty>}
      {rows.length > 0 && <><Heading>{t('hvWeeks')}</Heading><Weeks weeks={weeks} need={need} /></>}
      <Heading>{t('hvAdd')}</Heading>
      <PlantingForm />
      <Heading>{t('hvAll')}</Heading>
      {rows.slice(0, MOST_ROWS).map((r) => <FieldLine key={r.id} r={r} />)}
      {!rows.length && <Empty>{t('hvNone')}</Empty>}
    </Page>
  );
}

/** A bar for each of the next 12 weeks, with a gold mark where the mill has enough for that week. */
function Weeks({ weeks, need }: { weeks: M.HarvestWeek[]; need: number }) {
  const { t, f } = useApp(), most = Math.max(need, ...weeks.map((w) => w.kg)) || 1;
  return (
    <div className="bars weeks" style={{ marginTop: 10 }}>
      {weeks.map((w) => (
        <div key={w.from} className={`b${w.kg ? '' : ' none'}`}>
          <span>{f.dateShort(w.from)}</span>
          <div className="ruler"><span className="base" /><Bar as="span" className="fill" w={(w.kg / most) * 100} />{need > 0 && <span className="need" style={{ left: `${Math.min(99.5, (need / most) * 100)}%` }} />}</div>
          <b>{w.kg ? f.tn(w.kg) : '–'}{w.farmers > 0 && <small>{t('hvWeekN')(w.farmers)}</small>}</b>
        </div>
      ))}
    </div>
  );
}

/** One field: whose, when and how much. In the list of calls it has the buttons to write to them. */
function FieldLine({ r, call = false }: { r: M.PlantingRow; call?: boolean }) {
  const { V, t, f } = useApp(), day = f.dateShort(r.harvest_on);
  return (
    <div className="row" style={{ alignItems: 'flex-start' }} data-planting={r.id}>
      <div className="main">
        <div className="t">{r.farmer}</div>
        <div className="s">{[t('hvHa')(f.fmt(Number(r.area_ha), Number(r.area_ha) % 1 ? 1 : 0)), r.variety].filter(Boolean).join(' · ')}<span className={r.days < 0 ? 'neg' : r.days <= 10 ? 'wrn' : ''}>· {day}, {t('hvIn')(r.days)}</span>{!call && r.called_at && <span>· {t('hvCalledS')(f.dateShort(f.dayOf(r.called_at)))}</span>}<Waiting r={r} /></div>
        {!r._pending && (call ? (
          <div className="btns" style={{ marginTop: 10 }}>
            <a className="pill k sm" href={waLink(r.phone, t('hvText')({ who: r.farmer, mill: V.mill.name, day: f.dateLong(r.harvest_on) }))} target="_blank" rel="noopener"><Icon name="wa" />{t('farmerWrite')}</a>
            <button className="pill o sm" data-called={r.id} onClick={() => markCalled(r.id)}>{t('hvCalled')}</button>
          </div>
        ) : (
          <details className="parts"><summary>{t('changeIt')}</summary>
            <div className="more">
              <SaveForm name="harvest" plain onSave={(v) => moveHarvest(r.id, v)}>
                <Field name="harvest_on" label={t('hvHarvest')} type="date" required min={M.addDays(r.planted_on, 30)} max={M.addDays(r.planted_on, 365)} value={r.harvest_on} />
                <Field name="expected_kg" label={t('hvKg')} type="number" required min={1} value={Number(r.expected_kg)} />
                <button className="pill o sm" type="submit">{t('save')}</button>
              </SaveForm>
              <button className="swap" data-harvested={r.id} onClick={() => markHarvested(r.id)}>{t('hvOver')}</button>
            </div>
          </details>
        ))}
      </div>
      <div className="r">{f.tn(Number(r.expected_kg))}</div>
      {!call && !r._pending && <HideButton table="plantings" id={r.id} />}
    </div>
  );
}
