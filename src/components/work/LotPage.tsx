'use client';

// One lot: what came in, what was milled, handed back and paid, what is still open, and the form for the next step.
import { useState } from 'react';
import * as M from '@/lib/model';
import { closeLot, handOver, millLot, payFee, setTerms } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import { lotText, outText, termsText } from '@/lib/work-texts';
import { PrintText, SendText } from '../shared/Receipts';
import { Field, HowPick, Pick, SaveForm } from '../ui/Form';
import { Heading, Tabs } from '../ui/Layout';
import Page from '../ui/Page';
import { HideButton, Waiting } from '../ui/Row';
import { LotState } from './LotLine';
import TermsForm from './TermsForm';

type Job = 'mill' | 'hand' | 'pay';
const NEXT: Record<M.LotState, Job> = { terms: 'mill', mill: 'mill', hand: 'hand', pay: 'pay', done: 'hand' };

export default function LotPage({ lot }: { lot: M.LotRow }) {
  const { V, t, f } = useApp(), day = f.dateLong(f.dayOf(lot.created_at));
  const facts: [string, string, string?][] = [
    [t('lotIn'), f.kilos(Number(lot.paddy_kg))],
    ...(lot.driedKg ? [[t('lotDried'), f.kilos(lot.driedKg)]] as [string, string][] : []),
    ...(V.canSee('tollRunsSee') ? [[t('lotMilled'), f.kilos(lot.milledKg)], [t('lotRice'), lot.milledKg ? `${f.kilos(lot.riceKg)} (${f.pct((lot.riceKg / lot.milledKg) * 100)})` : '–']] as [string, string][] : []),
    ...(lot.left.paddy && !lot.closed_at ? [[t('lotLeft'), f.kilos(lot.left.paddy)]] as [string, string][] : []),
  ];
  return (
    <Page name="toll" title={lot.who} sub={<>{[lot.code, day].filter(Boolean).join(' · ')}<Waiting r={lot} /></>}>
      <p className="lotstate"><LotState lot={lot} /></p>
      <div className="lines">{facts.map(([name, value]) => <div key={name}><span>{name}</span><b>{value}</b></div>)}</div>
      {V.money && lot.terms && <Due lot={lot} />}
      <p className="e-note">{[lot.moisture_pct && `${t('moistL').replace(' (%)', '')} ${f.pct(Number(lot.moisture_pct))}`, lot.sacks && `${lot.sacks} ${t('sacksL').toLowerCase().replace(/jumlah |number of /, '')}`, lot.doc_no, lot.weighed === 'scale' && t('weighedScale'), lot.note].filter(Boolean).join(' · ')}</p>
      <div className="btns"><SendText text={lotText(useApp(), lot)} phone={phoneOf(lot)} label={t('sendIn')} /></div>
      {lot.state === 'terms' && V.canSee('tollDeal') && !lot._pending && <><Heading>{t('termsSet')}</Heading><TermsForm note={t('termsFirst')} onSave={(v) => setTerms(lot.owner_id, v, V.lots.filter((l) => l.owner_id === lot.owner_id && !l.terms_id && !l.closed_at && !l._pending).map((l) => l.id))} /></>}
      {!lot.closed_at && <Record lot={lot} />}
      <History lot={lot} />
      {V.canSee('tollDeal') && !lot._pending && (
        <div className="btns" style={{ marginTop: 18 }}>
          {lot.state !== 'done' && <button className="swap" data-closelot={lot.id} onClick={() => closeLot(lot.id)}>{t('lotClose')}</button>}
          {!lot.runs.length && !lot.outs.length && !lot.fees.length && <HideButton table="toll_lots" id={lot.id} />}
        </div>
      )}
    </Page>
  );
}
function phoneOf(lot: M.LotRow) { return useApp().data.tollOwners.find((o) => o.id === lot.owner_id)?.phone; }

/** What was agreed, and what has to go back and be paid because of it. */
function Due({ lot }: { lot: M.LotRow }) {
  const app = useApp(), { t, f } = app;
  const made = lot.runs.map((r) => M.tollResult(r, lot.terms)!), due = made.reduce((a, x) => a + x.dueKg, 0), kept = made.reduce((a, x) => a + x.keptKg, 0), paid = lot.fees.reduce((a, x) => a + Number(x.amount_rp), 0);
  const more = M.TOLL_ITEMS.filter((k) => k !== 'rice' && k !== 'paddy' && lot.left[k] > 0);
  return (
    <>
      <Heading>{t('terms')}</Heading>
      <p className="lab" style={{ margin: '10px 0' }}>{termsText(app, lot.terms!)}</p>
      <div className="lines">
        <div><span>{t('lotDue')}</span><b>{f.kilos(due)}</b></div>
        {lot.outs.length > 0 && <div className="sub"><span>{t('lotHanded')}</span><b>−{f.kilos(lot.outs.filter((o) => o.item === 'rice').reduce((a, o) => a + Number(o.kg), 0))}</b></div>}
        <div><span>{t('lotHere')}{more.length > 0 && <small>{more.map((k) => `${t('items')[k]} ${f.kilos(lot.left[k])}`).join(' · ')}</small>}</span><b className={lot.left.rice ? 'wrn' : ''}>{f.kilos(lot.left.rice)}</b></div>
        {Math.abs(kept) > 0.05 && <div><span>{t('lotKept')}</span><b className={kept < 0 ? 'neg' : ''}>{f.kilos(kept)}</b></div>}
        {lot.feeRp > 0 && <div><span>{t('lotFee')}</span><b>{f.rp(lot.feeRp)}</b></div>}
        {paid > 0 && <div className="sub"><span>{t('lotPaid')}</span><b>−{f.rp(paid)}</b></div>}
        {lot.feeRp > 0 && <div><span>{t('lotOpen')}</span><b className={lot.feeLeft ? 'wrn' : 'pos'}>{f.rp(lot.feeLeft)}</b></div>}
      </div>
    </>
  );
}

/** The milling result, the handover or the fee: the one that is next is open. */
function Record({ lot }: { lot: M.LotRow }) {
  const { V, t } = useApp();
  const jobs = ([['mill', V.canSee('tollMill') && lot.left.paddy > 0, t('doMill')], ['hand', V.canSee('tollOut') && !!lot.terms && (lot.runs.length > 0 || lot.left.paddy > 0), t('doHand')], ['pay', V.canSee('tollFee') && lot.feeLeft > 0, t('doPay')]] as const).filter(([, may]) => may).map(([k, , name]) => [k, name] as const);
  const [picked, setPicked] = useState<Job | null>(null);
  if (!jobs.length) return null;
  const job = jobs.find(([k]) => k === (picked ?? NEXT[lot.state]))?.[0] ?? jobs[0][0], Form = { mill: MillForm, hand: HandForm, pay: PayForm }[job];
  return (
    <>
      <Heading>{t('doL')}</Heading>
      {jobs.length > 1 && <Tabs attr="lotjob" items={jobs} value={job} onPick={setPicked} style={{ marginBottom: 16 }} />}
      <Form key={`${job}${lot.runs.length}${lot.outs.length}${lot.fees.length}`} lot={lot} />
    </>
  );
}

const KILOS = { type: 'number', inputMode: 'decimal', step: 'any' } as const;
function MillForm({ lot }: { lot: M.LotRow }) {
  const { t } = useApp();
  return (
    <SaveForm name="tollrun" plain onSave={(v) => millLot(lot, v)}>
      <div className="two"><Field name="paddy_kg" label={t('paddyMilled')} {...KILOS} required min={1} value={lot.left.paddy} /><Field name="rice_kg" label={t('riceOut')} {...KILOS} required min={1} /></div>
      <div className="two"><Field name="broken_kg" label={t('broken')} {...KILOS} min={0} /><Field name="bran_kg" label={t('bran')} {...KILOS} min={0} /></div>
      <Field name="husk_kg" label={t('husk')} {...KILOS} min={0} />
      <button className="pill k" type="submit">{t('save')}</button>
    </SaveForm>
  );
}
function HandForm({ lot }: { lot: M.LotRow }) {
  const { t, f } = useApp(), here = M.TOLL_ITEMS.filter((k) => lot.left[k] > 0), [item, setItem] = useState(here[0] ?? 'rice');
  return (
    <SaveForm name="tollout" plain onSave={(v) => handOver(lot, v)}>
      <Pick name="item" label={t('handWhat')} value={item} options={(here.length ? here : ['rice'] as const).map((k) => [k, `${t('items')[k]}, ${f.kilos(lot.left[k])}`] as const)} onChange={(e) => setItem(e.target.value as typeof item)} />
      <Field key={item} name="kg" label={t('weightL') + ' (kg)'} {...KILOS} required min={0.1} value={lot.left[item] || ''} />
      <Field name="taken_by" label={t('handTo')} required maxLength={80} value={lot.who} />
      <button className="pill k" type="submit">{t('handSave')}</button>
    </SaveForm>
  );
}
function PayForm({ lot }: { lot: M.LotRow }) {
  const { t } = useApp();
  return (
    <SaveForm name="tollfee" plain onSave={(v) => payFee(lot, v)}>
      <Field name="amount_rp" label={t('amountRp')} type="number" required min={1} value={lot.feeLeft} />
      <HowPick />
      <button className="pill k" type="submit">{t('paySave')}</button>
    </SaveForm>
  );
}

/** Everything that was done with this lot, the newest first. */
function History({ lot }: { lot: M.LotRow }) {
  const app = useApp(), { V, t, f } = app;
  type Line = { id: string; at: string; table: 'toll_runs' | 'toll_outs' | 'toll_fees'; title: string; more: string; value: string; waits?: boolean; text?: string };
  const lines: Line[] = [
    ...lot.runs.map((r): Line => ({ id: r.id, at: r.created_at, table: 'toll_runs', title: t('doMill'), more: `${f.kilos(Number(r.paddy_kg))} ${t('items').paddy.toLowerCase()}`, value: f.kilos(Number(r.rice_kg)), waits: r._pending })),
    ...lot.outs.map((o): Line => ({ id: o.id, at: o.created_at, table: 'toll_outs', title: `${t('doHand')}: ${t('items')[o.item].toLowerCase()}`, more: t('lotHandedTo')(o.taken_by), value: f.kilos(Number(o.kg)), waits: o._pending, text: outText(app, lot, o) })),
    ...lot.fees.map((x): Line => ({ id: x.id, at: x.created_at, table: 'toll_fees', title: t('lotPaidHow'), more: t('hows')[x.how], value: f.rp(Number(x.amount_rp)), waits: x._pending })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  if (!lines.length) return null;
  return (
    <>
      <Heading>{t('lotHistory')}</Heading>
      {lines.map((x) => (
        <div key={x.id} className="row">
          <div className="main"><div className="t" style={{ fontSize: 16 }}>{x.title}</div><div className="s">{f.when(x.at)} · {x.more}<Waiting r={{ _pending: x.waits }} /></div></div>
          <div className="r">{x.value}</div>
          {x.text && <><SendText text={x.text} phone={phoneOf(lot)} /><PrintText text={x.text} /></>}
          {!x.waits && V.canSee('hide') && !lot.closed_at && <HideButton table={x.table} id={x.id} />}
        </div>
      ))}
    </>
  );
}
