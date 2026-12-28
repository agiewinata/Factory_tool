'use client';

// Advances to farmers (kasbon): who still owes how much, paying back, giving a new one, and the latest 30.
import { Fragment, useState } from 'react';
import { useApp } from '@/lib/store';
import { giveAdvance, repayAdvance, today } from '@/lib/saves';
import type { Id } from '@/lib/types';
import { Field, HowPick, MillPick, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import { HideButton, Waiting } from '@/components/ui/Row';
import Page from '@/components/ui/Page';

const MOST_ROWS = 30;
const MOST_NAMES = 500; // more names than this make the name box slow

export default function AdvancesPage() {
  const { V, data, t, f } = useApp();
  const mayAdd = V.canSee('advancesAdd');
  const names = new Map(data.farmers.map((x) => [x.id, x.name]));
  const owing = [...V.advLeft.entries()].filter(([, v]) => v.left > 0).sort((a, b) => b[1].left - a[1].left);
  const total = owing.reduce((sum, [, v]) => sum + v.left, 0);
  return (
    <Page name="advances">
      <div className="duo owed">
        <div><span className="lab">{t('advTotal')}</span><b className={total ? 'wrn' : ''}>{f.jt(total)}</b><small className="lab">{t('advN')(owing.length)}</small></div>
      </div>
      <Heading>{t('advOwing')}</Heading>
      <OwingFarmers owing={owing} names={names} mayAdd={mayAdd} />
      {mayAdd && <AdvanceForm />}
      <LatestAdvances names={names} mayAdd={mayAdd} />
    </Page>
  );
}

/** The farmers with an advance to pay back. The form opens under the farmer who pays. */
function OwingFarmers({ owing, names, mayAdd }: { owing: [Id, { left: number; lastGiven: string | null }][]; names: Map<Id, string>; mayAdd: boolean }) {
  const { t, f } = useApp();
  const [paying, setPaying] = useState<Id | null>(null);
  if (!owing.length) return <Empty>{t('advNone')}</Empty>;
  return owing.map(([id, v]) => (
    <Fragment key={id}>
      <div className="row">
        <div className="main">
          <div className="t" style={{ fontSize: 16 }}>{names.get(id) || '–'}</div>
          <div className="s">{v.lastGiven ? t('advLast')(f.dateShort(v.lastGiven)) : ''}</div>
        </div>
        <div className="r">{f.rp(v.left)}</div>
        {mayAdd && paying !== id && <button className="swap" data-repay={id} onClick={() => setPaying(id)}>{t('repayBtn')}</button>}
      </div>
      {mayAdd && paying === id && <RepayForm farmerId={id} left={v.left} onClose={() => setPaying(null)} />}
    </Fragment>
  ));
}

/** How much a farmer paid back; it starts with everything that is left. */
function RepayForm({ farmerId, left, onClose }: { farmerId: Id; left: number; onClose: () => void }) {
  const { V, t, f } = useApp();
  return (
    <SaveForm name="repay" data={{ 'data-fid': farmerId }} style={{ border: 0, padding: '4px 0 14px' }} onSave={async (v) => { await repayAdvance(farmerId, v); onClose(); }}>
      <Field name="amount_rp" className="fld sm" label={t('repayQ')(f.rp(left))} type="number" required min={1} max={left} value={left} autoFocus />
      <MillPick mills={V.millsWhere('advancesAdd')} />
      <HowPick />
      <button className="pill k" type="submit">{t('save')}</button>{' '}
      <button className="swap" type="button" data-repay="" onClick={onClose}>{t('cancel')}</button>
    </SaveForm>
  );
}

function AdvanceForm() {
  const { V, data, t } = useApp();
  return (
    <>
      <Heading>{t('advAdd')}</Heading>
      <SaveForm name="advance" plain onSave={giveAdvance}>
        <datalist id="dl-farmers">{data.farmers.slice(0, MOST_NAMES).map((x) => <option key={x.id} value={x.name} />)}</datalist>
        <Field name="farmer" label={t('farmer')} required maxLength={80} list="dl-farmers" autoComplete="off" />
        <Field name="amount_rp" label={t('amountRp')} type="number" required min={1} max={10000000000} />
        <Field name="given_on" label={t('dateL')} type="date" required max={today()} value={today()} />
        <MillPick mills={V.millsWhere('advancesAdd')} optional />
        <HowPick />
        <Field name="note" label={t('note')} maxLength={200} />
        <p className="lab">{t('advHint')}</p>
        <button className="pill k" type="submit">{t('advGive')}</button>
      </SaveForm>
    </>
  );
}

/** The latest advances and paybacks, newest first. */
function LatestAdvances({ names, mayAdd }: { names: Map<Id, string>; mayAdd: boolean }) {
  const { data, t, f } = useApp();
  const latest = (data.advances || []).filter((r) => !r.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, MOST_ROWS);
  if (!latest.length) return null;
  return (
    <>
      <Heading>{t('advHist')}</Heading>
      {latest.map((r) => {
        const repaid = r.kind === 'repay';
        return (
          <div key={r.id} className="row">
            <div className="main">
              <div className="t" style={{ fontSize: 16 }}>{names.get(r.farmer_id) || '–'}</div>
              <div className="s">{f.dateShort(String(r.given_on || today()).slice(0, 10))} · {repaid ? t('advRepaid') : t('advGiven')}{r.how === 'transfer' ? ` · ${t('hows').transfer}` : ''}{r.note ? ` · ${r.note}` : ''}<Waiting r={r} /></div>
            </div>
            <div className={`r ${repaid ? 'pos' : ''}`}>{repaid ? '−' : ''}{f.rp(Number(r.amount_rp))}</div>
            {mayAdd && !r._pending && <HideButton table="advances" id={r.id} />}
          </div>
        );
      })}
    </>
  );
}
