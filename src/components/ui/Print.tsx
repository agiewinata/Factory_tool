'use client';

// For pages that are also a sheet of paper: a button that prints, and a head that only the paper shows. The rest is in app/print.css.
import { useApp } from '@/lib/store';
import Icon from './Icon';

export default function PrintButton({ label }: { label: string }) {
  return <button className="pill k" data-printpage onClick={() => window.print()}><Icon name="printer" />{label}</button>;
}
export function PrintHead({ title, no }: { title: string; no?: string | null }) {
  const { V, company } = useApp();
  return <div className="onpaper"><b>{title}{no && ` ${no}`}</b><span>{company} · {V.mill.name}</span></div>;
}
