'use client';

// A name to type, with the names we know as suggestions. A new name is written down by itself.
import type { Buyer, Farmer } from '@/lib/types';
import { Field } from '../../ui/Form';

const MOST_NAMES = 500; // more names than this make the box slow

export default function NameField({ name, label, people, value }: { name: string; label: string; people: (Farmer | Buyer)[]; value?: string }) {
  return (
    <>
      <datalist id={`dl-${name}`}>{people.slice(0, MOST_NAMES).map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <Field name={name} label={label} value={value} required maxLength={80} list={`dl-${name}`} autoComplete="off" />
    </>
  );
}
