'use client';

// Approvals: advances, expenses and payments above the limit wait here for the owner. Below them the owner's rules.
import type { ReactNode } from 'react';
import { useApp } from '@/lib/store';
import { approve, refuseRecord, saveLimit, togglePhotoRule } from '@/lib/saves';
import Icon from '@/components/ui/Icon';
import { Field, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import { millPrefix } from '@/components/ui/Row';
import Page from '@/components/ui/Page';
import { PhotoButton } from '@/components/shared/Receipts';
import TwoFigures from '@/components/shared/TwoFigures';

type Table = 'advances' | 'expenses' | 'pay';

export default function ApprovalsPage() {
  const { V, t, f } = useApp();
  const { ok, owner, limit } = V;
  const note = (r: { note?: string | null }) => (r.note ? ` · ${r.note}` : '');
  const asked = (r: { created_by?: string | null; created_at: string }) => t('okAsked')(V.who(r.created_by), f.when(r.created_at));
  return (
    <Page name="approvals">
      <TwoFigures figures={[
        { label: t('okWaiting'), value: ok.count, color: ok.count ? 'wrn' : '', note: owner ? t('okForYou') : t('okWaitOwner') },
        { label: t('okLimit'), value: limit ? f.jt(limit) : t('okLimitOff'), note: limit ? f.rp(limit) : t('okLimitOffS') },
      ]} />
      {!ok.count && <Empty pad={18}>{t('okNone')}</Empty>}
      {ok.adv.length > 0 && <Heading>{t('okAdv')}</Heading>}
      {ok.adv.map((r) => (
        <Request key={r.id} table="advances" id={r.id} title={V.farmerName(r.farmer_id)} amount={Number(r.amount_rp)}>
          {t('advGiven')} · {asked(r)}{note(r)}
        </Request>
      ))}
      {ok.exp.length > 0 && <Heading>{t('okExp')}</Heading>}
      {ok.exp.map((r) => (
        <Request key={r.id} table="expenses" id={r.id} title={t('expKinds')[r.kind] || r.kind} amount={Number(r.amount_rp)}>
          {millPrefix(V, r.mill_id)}{asked(r)}{note(r)}
        </Request>
      ))}
      {ok.pay.length > 0 && <Heading>{t('okPay')}</Heading>}
      {ok.pay.map((r) => (
        <Request key={r.id} table="pay" id={r.id} title={V.farmerName(r.farmer_id)} amount={Number(r.total_rp) - Number(r.advance_rp || 0)} extra={<PhotoButton r={r} />}>
          {millPrefix(V, r.mill_id)}{f.fmt(Number(r.net_kg))} kg · {f.rp(r.price_per_kg)}/kg · {t('okBought')(V.who(r.created_by), f.when(r.created_at))}
        </Request>
      ))}
      {owner && <Rules />}
    </Page>
  );
}

/** One record that waits. The owner gets the buttons, others read that it waits. */
function Request({ table, id, title, amount, extra, children }: { table: Table; id: string; title: string; amount: number; extra?: ReactNode; children: ReactNode }) {
  const { V, t, f } = useApp();
  return (
    <div className="row okr" style={{ alignItems: 'flex-start' }}>
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{title}</div>
        <div className="s" style={{ display: 'block' }}>{children}</div>
        {V.owner ? (
          <div className="acts" style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <button className="pill k sm" data-okyes={`${table}:${id}`} onClick={() => approve(table, id)}><Icon name="ok" />{table === 'pay' ? t('okPayYes') : t('okYes')}</button>
            {table !== 'pay' && <button className="pill o sm" data-okno={`${table}:${id}`} onClick={() => refuseRecord(table, id)}>{t('okNo')}</button>}
          </div>
        ) : <div className="s" style={{ marginTop: 4 }}>{t('okWaitOwner')}</div>}
      </div>
      <div className="r">{f.rp(amount)}</div>
      {extra}
    </div>
  );
}

/** The owner's rules: the approval limit, and which mills must take a photo of the scale. */
function Rules() {
  const { V, t } = useApp();
  return (
    <>
      <Heading>{t('okRulesT')}</Heading>
      <SaveForm name="rules" plain onSave={saveLimit}>
        <Field name="limit" label={t('okLimitL')} type="number" min={1} max={100000000000} value={V.limit} placeholder={t('okLimitOff')} />
        <p className="lab">{t('okLimitHint')}</p>
        <button className="pill k" type="submit">{t('saveSet')}</button>
      </SaveForm>
      {V.mills.map((m) => (
        <div key={m.id} className="row">
          <div className="main">
            <div className="t" style={{ fontSize: 16 }}>{t('photoRule')}</div>
            <div className="s">{m.name} · {m.need_photo ? t('photoOn') : t('photoOff')}</div>
          </div>
          <button className="sw" role="switch" aria-checked={!!m.need_photo} aria-label={`${t('photoRule')}: ${m.name}`} data-photorule={m.id} onClick={() => togglePhotoRule(m)} />
        </div>
      ))}
    </>
  );
}
