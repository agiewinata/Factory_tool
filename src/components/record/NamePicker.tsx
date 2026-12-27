'use client';

// Who it is: tap a name, or type one. People we know come first, also when a letter is wrong, and a new person is only made on purpose.
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { findPeople } from '@/lib/model';
import { useApp } from '@/lib/store';
import type { Buyer, Farmer, Id } from '@/lib/types';
import Icon from '../ui/Icon';
import Choice from './Choice';

type Person = Farmer | Buyer;
/** Nobody yet, someone we know (`id`), or someone new (`fresh`). */
export interface Who { id: Id | null; name: string; fresh: boolean }

interface Props {
  people: Person[];
  /** Shown while nothing is typed. */
  usual?: Person[];
  value: Who;
  /** `sure`: someone we know was picked, so it can go on. */
  onChange: (who: Who, sure: boolean) => void;
  /** More choices at the end of the list. */
  children?: ReactNode;
  /** In a form: the name of the box, and what the form says when nobody was picked. */
  name?: string;
  missing?: string;
}

export default function NamePicker({ people, usual = [], value, onChange, children, name, missing }: Props) {
  const { t } = useApp();
  const list = useRef<HTMLDivElement>(null);
  const typed = value.name.trim(), searching = !!typed && !value.id;
  const known = usual.length ? usual : people.filter((p) => p.id === value.id);
  const found = searching ? findPeople(people, typed) : known.map((person) => ({ person, near: false }));
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.setCustomValidity(missing && !value.id && !value.fresh ? missing : ''); });
  const pick = (p: Person) => onChange({ id: p.id, name: p.name, fresh: false }, true);
  const type = (name: string) => onChange({ id: findPeople(people, name).find(({ person }) => person.name.toLowerCase() === name.trim().toLowerCase())?.person.id ?? null, name, fresh: false }, false);

  /** Enter picks the only one that fits, or makes a new person when nobody does. With several it goes to the first of them. */
  const enter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !typed) return;
    e.preventDefault();
    const fits = found.filter((x) => !x.near);
    if (value.id) onChange(value, true);
    else if (fits.length === 1) pick(fits[0].person);
    else if (!found.length) onChange({ ...value, fresh: true }, false);
    else list.current?.querySelector<HTMLElement>('.choice')?.focus();
  };
  return (
    <>
      <label className="search"><Icon name="search" /><input ref={box} name={name} data-who-input aria-label={t('typeName')} placeholder={t('typeName')} value={value.name} onChange={(e) => type(e.target.value)} onKeyDown={enter} autoComplete="off" maxLength={80} /></label>
      <div className="choices" ref={list}>
        {found.map(({ person: p, near }) => <Choice key={p.id} title={p.name} sub={near ? t('maybeMeant') : p.village} picked={value.id === p.id} data={{ 'data-fw': p.id }} onPick={() => pick(p)} />)}
        {searching && <Choice title={t('newName')(typed)} sub={t('newPerson')} picked={value.fresh} data={{ 'data-fwnew': '' }} onPick={() => onChange({ ...value, fresh: true }, false)} />}
        {children}
      </div>
    </>
  );
}
