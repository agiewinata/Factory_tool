'use client';

// What was agreed with an owner of paddy: how the fee is worked out, how much rice goes back, and who keeps the bran.
import { useState } from 'react';
import { FEE_HOWS } from '@/lib/model';
import { useApp } from '@/lib/store';
import type { TollTerms } from '@/lib/types';
import { Field, Pick, SaveForm, type Values } from '../ui/Form';

export default function TermsForm({ now, note, onSave }: { now?: TollTerms; note: string; onSave: (v: Values) => Promise<void> }) {
  const { t } = useApp();
  const [how, setHow] = useState(now?.fee_how ?? 'paddy');
  return (
    <SaveForm name="terms" plain onSave={onSave}>
      <Pick name="fee_how" label={t('feeHow')} value={how} options={FEE_HOWS.map((k) => [k, t('feeHows')[k]] as const)} onChange={(e) => setHow(e.target.value as typeof how)} />
      {how === 'share'
        ? <Field name="fee_pct" label={t('feePct')} type="number" inputMode="decimal" step={0.1} required min={0.1} max={50} value={now?.fee_pct} />
        : <Field name="fee_rp" label={t('feeRp')} type="number" required min={0} max={100000} value={now?.fee_rp} />}
      <Field name="rice_pct" label={t('ricePct')} type="number" inputMode="decimal" step={0.1} min={30} max={80} value={now?.rice_pct} />
      <p className="lab" style={{ margin: '-6px 0 14px' }}>{t('ricePctHint')}</p>
      <Pick name="extras" label={t('extrasL')} value={now?.extras ?? 'mill'} options={(['mill', 'owner'] as const).map((k) => [k, t('extras')[k]] as const)} />
      <p className="lab">{note}</p>
      <button className="pill k" type="submit">{t('save')}</button>
    </SaveForm>
  );
}
