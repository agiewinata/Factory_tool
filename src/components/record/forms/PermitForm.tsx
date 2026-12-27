'use client';

// A business permit: a new one, or the next one after a permit that ends (`renew`).
import { useState } from 'react';
import { useApp } from '@/lib/store';
import * as M from '@/lib/model';
import { savePermit } from '@/lib/save-forms';
import type { Id, PermitKind } from '@/lib/types';
import { DateField, Field, Labelled, Pick, SaveForm } from '../../ui/Form';
import SheetHead from '../SheetHead';

const DATES = { min: '1950-01-01', max: '2100-01-01' };

export default function PermitForm({ permit, renew }: { permit: PermitKind; renew: Id | null }) {
  const { V, t } = useApp();
  const [old] = useState(() => V.permits.find((p) => p.id === renew)); // as it was when the sheet opened: saving hides it
  const [kind, setKind] = useState(old?.kind || permit);
  const words = (k: PermitKind) => t('permitKinds')[k] || t('permitKinds').other;
  const usualName = (k: PermitKind) => (k === 'other' ? '' : words(k)[0]);
  const [name, setName] = useState(old?.name || usualName(kind));

  /** Another kind fills in its usual name, unless someone typed their own. */
  const pickKind = (k: PermitKind) => {
    const typed = name.trim();
    if (!typed || M.PERMIT_KINDS.some((x) => words(x)[0] === typed)) setName(usualName(k));
    setKind(k);
  };

  // Only someone with a role in the whole company may add a permit for all of it.
  const all = V.canAt(null, 'permitsAdd');
  const places = [...(all ? [['', t('allBiz')] as const] : []), ...V.millsWhere('permitsAdd').map((m) => [m.id, m.name] as const)];
  return (
    <>
      <SheetHead title={old ? t('permitRenew') : t('permitAdd')} />
      <div className="sbody">
        <SaveForm name="permit" data={{ 'data-renew': old?.id || '' }} onSave={(v) => savePermit(v, old?.id || null)}>
          {/* The new end date is what renewing is about, so it comes first and cannot be forgotten. */}
          {old && <DateField label={t('permitUntilNew')} name="expires_on" {...DATES} min={V.day} required />}
          <Pick label={t('permitKind')} name="kind" data-pkind options={M.PERMIT_KINDS.map((k) => [k, words(k)[0]] as const)} value={old?.kind || permit} hint={words(kind)[1]} onChange={(e) => pickKind(e.target.value as PermitKind)} />
          <Labelled label={t('permitName')} name="name">
            {({ onInput, ...more }) => <input name="name" type="text" value={name} onChange={(e) => { onInput(); setName(e.target.value); }} required maxLength={80} autoComplete="off" {...more} />}
          </Labelled>
          {places.length > 1 ? <Pick label={t('millL')} name="mill_id" options={places} value={old?.mill_id || ''} /> : <input type="hidden" name="mill_id" value={places[0]?.[0] || ''} />}
          <Field label={t('permitNo')} name="number" value={old?.number} maxLength={60} optional autoComplete="off" />
          <DateField label={t('permitFrom')} name="issued_on" value={old && V.day} {...DATES} optional />
          {!old && <DateField label={t('permitUntil')} name="expires_on" {...DATES} optional hint={t('permitUntilS')} />}
          <Field label={t('note')} name="note" maxLength={200} optional autoComplete="off" />
        </SaveForm>
      </div>
    </>
  );
}
