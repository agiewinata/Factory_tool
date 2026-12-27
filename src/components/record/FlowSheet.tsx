'use client';

// Recording a truck, a purchase, a milling result or a sale, step by step.
// It holds what was typed so far; the rules are in lib/flow.ts and each step has its own file here.
import { useEffect, useRef, useState } from 'react';
import { getApp, set, useApp, type SheetContent } from '@/lib/store';
import { closeSheet, openSheet } from '@/lib/actions';
import { checkStep, newFlow, num, numberAsked, saveFlow, stepNames, type Flow, type SavedRecord } from '@/lib/flow';
import { sendOutbox, showPending } from '@/lib/refresh';
import type { Id } from '@/lib/types';
import CheckStep from './CheckStep';
import NumberStep from './NumberStep';
import Saved from './Saved';
import StepHead from './StepHead';
import TruckStep from './TruckStep';
import WhoStep from './WhoStep';

export default function FlowSheet({ start }: { start: Extract<SheetContent, { kind: 'flow' }> }) {
  const app = useApp();
  const { S, V, t } = app;
  const [flow, setFlow] = useState(() => newFlow(app, start.flow, { gate: start.gate ?? null, who: start.who ?? null, whoName: start.whoName ?? '' }));
  const [saved, setSaved] = useState<SavedRecord | null>(null);
  const saving = useRef(false);

  const s = V.snapOf(flow.mill);
  const noMill = !s && !saved;
  useEffect(() => { if (noMill) closeSheet(); }, [noMill]);
  if (saved) return <Saved {...saved} />;
  if (!s) return null;

  /** Any change also clears the red line. */
  const change = (patch: Partial<Flow>) => setFlow((old) => ({ ...old, err: '', ...patch }));
  /** Another mill has its own trucks and prices, so the record starts again; who and what was picked stays. */
  const pickMill = (mill: Id) => {
    const { kind, who, whoName, item, plate, phone } = flow;
    set({ mill });
    setFlow(newFlow(getApp(), kind, { who, whoName, item, plate, phone }));
  };
  const back = () => { if (flow.step > 1) change({ step: flow.step - 1 }); else openSheet({ kind: 'menu' }); };
  const next = () => {
    const err = checkStep(app, flow);
    change(err ? { err } : { step: flow.step + 1 });
  };
  const save = () => {
    if (saving.current) return; // a double tap saves once
    const outcome = saveFlow(app, flow);
    if ('error' in outcome) { change({ err: outcome.error }); return; }
    saving.current = true;
    setSaved(outcome);
    showPending();
    sendOutbox();
  };

  const asked = numberAsked(flow);
  const last = flow.step === stepNames(flow.kind, S.lang).length;
  const step = { flow, s, change };
  return (
    <>
      <StepHead flow={flow} onBack={back} />
      {flow.kind === 'truck' ? <TruckStep {...step} pickMill={pickMill} />
        : flow.step === 1 ? <WhoStep {...step} pickMill={pickMill} />
          : asked ? <NumberStep key={asked} {...step} asked={asked} />
            : <CheckStep {...step} />}
      {flow.err && <p className="ferr" role="alert">{flow.err}</p>}
      {last
        ? <button key="save" className="pill y" style={{ width: '100%' }} data-save onClick={save}>{t('save')}</button>
        : <button key={flow.step} className="pill k" style={{ width: '100%' }} data-nx disabled={!!asked && !(num(flow[asked]) > 0)} onClick={next}>{t('next')}</button>}
    </>
  );
}
