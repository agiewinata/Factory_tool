'use client';

// Adding a mill: its name and size, and the first mill's settings and machines to start from.
import { addMillLike } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { Decimal, Field, SaveForm } from '../../ui/Form';

export default function NewMill() {
  const { V, data, t } = useApp();
  const first = V.mills[0], machines = (data.machines || []).filter((m) => m.mill_id === first?.id && !m.deleted_at).length;
  return (
    <SaveForm name="newmill" onSave={addMillLike} button={t('addMill')}>
      <Field label={t('millName')} name="name" required maxLength={80} autoComplete="off" />
      <Decimal label={t('capT')} name="capacity_t_day" min={0.1} max={100000} required value={first?.capacity_t_day ?? 50} />
      {first && <label className="tick"><input type="checkbox" name="copy" defaultChecked /><span><b>{t('copyFrom')(first.name)}</b><br /><small className="lab">{t('copyWhat')(machines)}</small></span></label>}
      <p className="lab">{t('addMillHint')}</p>
    </SaveForm>
  );
}
