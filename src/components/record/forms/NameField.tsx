'use client';

// The farmer or buyer in a form: someone we know, or a new person. The form sends the id, or the name with `_new`.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import type { Buyer, Farmer, Id } from '@/lib/types';
import { useProblem } from '../../ui/Form';
import NamePicker, { type Who } from '../NamePicker';

export default function NameField({ name, label, people, start }: { name: string; label: string; people: (Farmer | Buyer)[]; /** Already picked. */ start?: Id }) {
  const [who, setWho] = useState<Who>(() => { const p = people.find((x) => x.id === start); return { id: p?.id ?? null, name: p?.name ?? '', fresh: false }; });
  const { t } = useApp(), box = `${name}_typed`, { wrong, clear } = useProblem(box);
  return (
    <div className="fld" data-namefield={name}>
      <span>{label}</span>
      {wrong && <span className="err" role="alert">{wrong}</span>}
      <NamePicker people={people} value={who} onChange={(next) => { setWho(next); clear(); }} name={box} missing={who.name.trim() ? t('pickName') : t('nameNeeded')} />
      <input type="hidden" name={`${name}_id`} value={who.id ?? ''} />
      <input type="hidden" name={`${name}_new`} value={who.fresh ? who.name : ''} />
    </div>
  );
}
