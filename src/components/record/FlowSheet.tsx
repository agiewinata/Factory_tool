'use client';

// Recording a truck, a purchase, a milling result or a sale, step by step.
// It holds what was typed so far; the rules are in lib/flow.ts and lib/flow-check.ts, and each step has its own file in steps/.
import { useEffect, useRef, useState } from 'react';
import { closeSheet, errMsg, markTyped, openRecord, openSheet, setStepBack } from '@/lib/actions';
import { fixFlow, lastStep, newFlow, num, numberAsked, onward, orderFlow, typeKey, whoOpen, withPrice, type Flow } from '@/lib/flow';
import { checkLast, checkStep, oddities } from '@/lib/flow-check';
import { removeWrong, saveFlow, type SavedRecord } from '@/lib/flow-save';
import { findRecord } from '@/lib/lines';
import { photoUrl } from '@/lib/records';
import { sendOutbox, showPending } from '@/lib/refresh';
import { asDataUrl } from '@/lib/files';
import { getApp, set, useApp, type SheetContent } from '@/lib/store';
import type { Id } from '@/lib/types';
import FlowHead from './steps/FlowHead';
import CheckStep from './steps/CheckStep';
import NumberStep from './steps/NumberStep';
import TruckStep from './steps/TruckStep';
import WhoStep from './steps/WhoStep';
import Saved from './Saved';

type Start = Extract<SheetContent, { kind: 'flow' }>;
function firstFlow({ flow, fix, gate, who = null, whoName = '', order }: Start): Flow {
  const app = getApp(), wrong = fix && findRecord(app.data, fix.table, fix.id), ordered = order && app.V.orders.find((o) => o.id === order);
  if (wrong && fix && flow !== 'truck') return fixFlow(app, flow, fix.table, wrong);
  return ordered ? orderFlow(app, ordered) : newFlow(app, flow, { gate: gate ?? null, who, whoName, step: who ? 2 : 1 });
}

export default function FlowSheet({ start }: { start: Start }) {
  const app = useApp();
  const { V, t } = app;
  const [flow, setFlow] = useState(() => firstFlow(start));
  const [saved, setSaved] = useState<SavedRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const { kind, step, fix } = flow, last = lastStep(kind);

  /** Any change also clears the red line. Something else that is sold, or someone else who buys it, has another last price. */
  const change = (patch: Partial<Flow>) => {
    const next = (old: Flow) => ({ ...old, err: '', ...patch });
    markTyped();
    setFlow((old) => ('item' in patch || 'who' in patch ? withPrice(getApp(), next(old)) : next(old)));
  };
  const back = () => {
    if (saved || (step === 1 && !flow.hop)) return false;
    change(flow.hop ? onward(flow) : { step: step - 1 });
    return true;
  };
  useEffect(() => { setStepBack(back); return () => setStepBack(null); });
  useOldPhoto(start, change);

  const s = V.snapOf(flow.mill), gone = !s && !saved;
  useEffect(() => { if (gone) closeSheet(); }, [gone]);
  useEnter(step === last && !saved && !gone && !busy, () => save());
  if (saved) return <Saved {...saved} />;
  if (!s) return null;

  /** Another mill has its own trucks and prices, so the record starts again; who and what was picked stays. */
  const pickMill = (mill: Id) => {
    const { who, whoName, fresh, item, plate, phone } = flow;
    set({ mill });
    setFlow(newFlow(getApp(), kind, { who, whoName, fresh, item, plate, phone }));
  };
  const next = () => {
    const err = checkStep(app, flow);
    change(err ? { err } : onward(flow));
  };
  const save = async () => {
    if (saving.current) return; // a double tap saves once
    const wrong = checkLast(app, flow, s);
    if (wrong) { change({ err: wrong }); return; }
    saving.current = true;
    setBusy(true);
    try {
      const outcome = saveFlow(fix ? await removeWrong(fix) : app, flow);
      if ('error' in outcome) { change({ err: outcome.error }); return; }
      set({ sheet: { ...getApp().S.sheet, typed: false } });
      setSaved(outcome);
      showPending();
      sendOutbox();
    } catch (e) { change({ err: errMsg(e) }); } finally { saving.current = false; setBusy(false); }
  };

  const asked = numberAsked(flow), atEnd = step === last;
  const type = (key: string) => { markTyped(); setFlow((old) => typeKey(old, key)); };
  const props = { flow, s, change };
  const odd = atEnd ? oddities(app, flow, s) : [];
  const ready = asked ? num(flow[asked]) > 0 : step > 1 || (!whoOpen(flow) && (kind === 'mill' || !!flow.whoName.trim()));
  return (
    <>
      <FlowHead flow={flow} onBack={step > 1 || flow.hop ? back : fix ? () => openRecord(fix.table, fix.id) : () => openSheet({ kind: 'menu' })} />
      <div className="sbody">
        {kind === 'truck' ? <TruckStep {...props} pickMill={pickMill} />
          : step === 1 ? <WhoStep {...props} pickMill={pickMill} />
            : asked ? <NumberStep key={asked} {...props} asked={asked} onKey={type} onEnter={() => { if (ready) next(); }} />
              : <CheckStep {...props} odd={odd} />}
      </div>
      <div className="sfoot">
        {flow.err && <p className="err" role="alert">{flow.err}</p>}
        {atEnd
          ? <button key="save" className={kind === 'truck' || !odd.length ? 'btn y wide' : 'btn wide'} data-save disabled={busy} onClick={save}>{odd.length ? t('saveAnyway') : t('save')}</button>
          : <button key={step} className="btn k wide" data-nx disabled={!ready} onClick={next}>{t(flow.hop ? 'doneBtn' : 'next')}</button>}
      </div>
    </>
  );
}

/** On a computer Enter also saves on the last step, but not the same Enter that led there: first there has to be time to look. */
function useEnter(on: boolean, save: () => void) {
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => {
    if (!on) return;
    const since = Date.now();
    const press = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.repeat && Date.now() - since > 600 && !(e.target as Element).closest?.('input,select,button,a')) latest.current(); };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [on]);
}
/** A purchase that is written down again keeps its scale photo. */
function useOldPhoto({ fix }: Start, change: (patch: Partial<Flow>) => void) {
  useEffect(() => {
    const old = fix && (findRecord(getApp().data, fix.table, fix.id) as { photo?: string | null } | undefined)?.photo;
    if (!old) return;
    change({ photoBusy: true });
    photoUrl(old).then(asDataUrl).then((photo) => change({ photo, photoBusy: false }), () => change({ photoBusy: false }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
