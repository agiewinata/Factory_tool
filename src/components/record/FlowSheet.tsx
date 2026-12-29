'use client';

// Recording a truck, a purchase, a milling result or a sale, step by step, or writing a wrong one down again (`start.wrong`).
// It holds what was typed so far; the steps are in lib/flow.ts, the rules in lib/flow-check.ts, and each step has its own file here.
import { useEffect, useRef, useState } from 'react';
import { getApp, set, useApp, type SheetContent } from '@/lib/store';
import { closeSheet, errMsg, openSheet } from '@/lib/actions';
import { fixFlow, lastStep, newFlow, num, numberAsked, onward, withPrice, type Flow } from '@/lib/flow';
import { checkLast, checkStep, oddPrice } from '@/lib/flow-check';
import { saveFlow, type SavedRecord } from '@/lib/flow-save';
import { photoText } from '@/lib/outbox';
import { loadPhoto } from '@/lib/records';
import type { Id } from '@/lib/types';
import CheckStep from './CheckStep';
import { DeleteWrong } from './FixParts';
import NumberStep from './NumberStep';
import Saved from './Saved';
import StepHead from './StepHead';
import TruckStep from './TruckStep';
import WhoStep from './WhoStep';

type Start = Extract<SheetContent, { kind: 'flow' }>;
const WIDE = { width: '100%' };

export default function FlowSheet({ start }: { start: Start }) {
  const app = useApp();
  const { V, t } = app;
  const [flow, setFlow] = useState(() => (start.wrong
    ? fixFlow(app, start.flow, start.wrong)
    : newFlow(app, start.flow, { gate: start.gate ?? null, who: start.who ?? null, whoName: start.whoName ?? '' })));
  const [saved, setSaved] = useState<SavedRecord | null>(null);
  const saving = useRef(false);
  const { kind, step, wrong } = flow;

  /** Any change also clears the red line. Something else that is sold, or someone else who buys it, has another last price. */
  const change = (patch: Partial<Flow>) => setFlow((old) => {
    const next = { ...old, err: '', ...patch };
    return 'item' in patch || 'who' in patch ? withPrice(getApp(), next) : next;
  });
  useOldPhoto(start, change);

  const s = V.snapOf(flow.mill);
  const noMill = !s && !saved;
  useEffect(() => { if (noMill) closeSheet(); }, [noMill]);
  if (saved) return <Saved {...saved} />;
  if (!s) return null;

  /** Another mill has its own trucks and prices, so the record starts again; who and what was picked stays. */
  const pickMill = (mill: Id) => {
    const { who, whoName, item, plate, phone } = flow;
    set({ mill });
    setFlow(newFlow(getApp(), kind, { who, whoName, item, plate, phone }));
  };
  const back = () => {
    if (flow.hop) change(onward(flow));
    else if (wrong) closeSheet();
    else if (step > 1) change({ step: step - 1 });
    else openSheet({ kind: 'menu' });
  };
  const next = () => {
    const err = checkStep(app, flow);
    change(err ? { err } : onward(flow));
  };
  const save = async () => {
    if (saving.current) return; // a double tap saves once
    const err = checkLast(app, flow, s);
    if (err) { change({ err }); return; }
    saving.current = true;
    try { setSaved(await saveFlow(app, flow, s)); } catch (e) { change({ err: errMsg(e) }); } finally { saving.current = false; }
  };

  const asked = numberAsked(flow), last = step === lastStep(kind);
  const odd = last ? oddPrice(app, flow, s) : null;
  const props = { flow, s, change };
  return (
    <>
      <StepHead flow={flow} onBack={back} />
      {kind === 'truck' ? <TruckStep {...props} pickMill={pickMill} />
        : step === 1 ? <WhoStep {...props} pickMill={pickMill} />
          : asked ? <NumberStep key={asked} {...props} asked={asked} />
            : <CheckStep {...props} odd={odd} />}
      {flow.err && <p className="ferr" role="alert">{flow.err}</p>}
      {last
        ? <button key="save" className={odd ? 'pill o' : 'pill y'} style={WIDE} data-save onClick={save}>{t(odd ? 'saveAnyway' : wrong ? 'fixSave' : 'save')}</button>
        : <button key={step} className="pill k" style={WIDE} data-nx disabled={!!asked && !(num(flow[asked]) > 0)} onClick={next}>{t('next')}</button>}
      {last && wrong && <DeleteWrong kind={kind} id={wrong.id} />}
    </>
  );
}

/** A purchase that is written down again keeps its scale photo. */
function useOldPhoto({ wrong }: Start, change: (patch: Partial<Flow>) => void) {
  useEffect(() => {
    if (!wrong?.photo) return;
    change({ photoBusy: true });
    loadPhoto(wrong.photo).then(photoText).then((photo) => change({ photo, photoBusy: false }), () => change({ photoBusy: false }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
