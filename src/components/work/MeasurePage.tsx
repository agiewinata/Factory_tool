'use client';

// Measuring one batch: three numbers that are always needed, four more when they were measured, and a photo. While typing it says which limits the numbers are within.
import { useState } from 'react';
import { CLASSES, gradeOf, MEASURES, type Batch, type Measure } from '@/lib/model';
import { goTo } from '@/lib/nav';
import { saveSheet } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import PhotoPick from '../record/PhotoPick';
import { Field, SaveForm, type Values } from '../ui/Form';
import Page from '../ui/Page';
import { GradePill } from './SheetPage';

const MUST: Measure[] = ['water_pct', 'broken_pct', 'menir_pct'];
/** What the database takes: [least, most, smallest step]. */
const LIMITS: Record<Measure, [number, number, number]> = { water_pct: [5, 30, 0.1], broken_pct: [0, 100, 0.1], menir_pct: [0, 100, 0.1], polish_pct: [50, 100, 0.1], other_pct: [0, 100, 0.1], paddy_grains: [0, 1000, 1], dirt_pct: [0, 100, 0.01] };

export default function MeasurePage({ batch }: { batch: Batch }) {
  const { t, f } = useApp();
  const [typed, setTyped] = useState<Partial<Record<Measure, number | null>>>({}), [photo, setPhoto] = useState({ photo: '', photoBusy: false, err: '' });
  const ready = MUST.every((k) => typed[k] != null), { grade, tooMuch } = gradeOf(typed);
  const box = (k: Measure) => {
    const [min, max, step] = LIMITS[k];
    return <Field key={k} name={k} label={t('measures')[k]} type="number" inputMode="decimal" {...{ min, max, step }} required={MUST.includes(k)} onInput={(e) => { const v = e.currentTarget.value; setTyped((old) => ({ ...old, [k]: v === '' ? null : Number(v) })); }} />;
  };
  const save = async (v: Values) => { const how = await saveSheet(batch, v, photo.photo); goTo('quality'); return how; };
  return (
    <Page name="quality" title={t('qMeasureT')} sub={[t('qRice')(f.kilos(batch.riceKg)), f.when(batch.at), batch.who].filter(Boolean).join(' · ')}>
      <SaveForm name="sheet" plain onSave={save} style={{ marginTop: 18 }}>
        {MUST.map(box)}
        <details className="parts" style={{ marginBottom: 14 }}><summary>{t('qMore')}</summary><div className="more">{MEASURES.filter((k) => !MUST.includes(k)).map(box)}</div></details>
        <p className="graded" data-grade={grade ?? 'none'} aria-live="polite">{ready ? <><GradePill grade={grade} />{tooMuch.length > 0 && <small>{t('qTooMuch')}: {tooMuch.map((k) => t('measures')[k].replace(/[:(].*/, '').trim().toLowerCase()).join(', ')}</small>}</> : <small>{t('measures').water_pct.replace(' (%)', '')} {t('qAtMost')(f.pct(CLASSES.water_pct[0], 0))} · {t('measures').broken_pct.replace(' (%)', '').toLowerCase()} {t('qAtMost')(f.pct(CLASSES.broken_pct[0], 0))} ({t('gradesShort').premium})</small>}</p>
        <PhotoPick {...photo} label={t('qPhotoTake')} change={(patch) => setPhoto((old) => ({ ...old, ...patch }))} />
        {photo.err && <p className="ferr" role="alert">{photo.err}</p>}
        <Field name="note" label={t('note')} maxLength={200} />
        <button className="pill k" type="submit" disabled={photo.photoBusy}>{t('qSave')}</button>
      </SaveForm>
    </Page>
  );
}
