'use client';

// "Which mill?": only shows when this person may record at more than one.
import { millsFor, type Flow } from '@/lib/flow';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';
import { Tabs } from '../../ui/Layout';

export default function MillChoice({ flow, pickMill }: { flow: Flow; pickMill: (id: Id) => void }) {
  const app = useApp(), mills = millsFor(app, flow.kind);
  if (mills.length < 2) return null;
  return <><h2>{app.t('which')}</h2><Tabs attr="fm" items={mills.map((m) => [m.id, m.name] as const)} value={flow.mill ?? ''} onPick={pickMill} /></>;
}
