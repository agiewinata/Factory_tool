'use client';

// One owner of paddy: what was agreed with them, their lots, and their details.
import { OWNER_KINDS, type OwnerRow } from '@/lib/model';
import { saveOwner, setTerms } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import { termsText } from '@/lib/work-texts';
import { Field, Pick, SaveForm } from '../ui/Form';
import { Empty, Heading } from '../ui/Layout';
import Page from '../ui/Page';
import { LotLine } from './LotLine';
import TermsForm from './TermsForm';

export default function OwnerPage({ o }: { o: OwnerRow }) {
  const app = useApp(), { V, t, f } = app, lots = V.lots.filter((l) => l.owner_id === o.id), mayChange = V.canSee('tollDeal') && !o._pending;
  return (
    <Page name="toll" title={o.name} sub={[t('ownerKinds')[o.kind], o.phone].filter(Boolean).join(' · ')}>
      <div className="lines" style={{ marginTop: 14 }}>
        <div><span>{t('lotIn')}</span><b>{f.kilos(o.paddyKg)}</b></div>
        {V.money && <><div><span>{t('ownerBack')}</span><b>{f.kilos(o.backKg)}</b></div><div><span>{t('lotHere')}</span><b className={o.leftKg ? 'wrn' : ''}>{f.kilos(o.leftKg)}</b></div><div><span>{t('lotOpen')}</span><b className={o.feeLeft ? 'wrn' : ''}>{f.rp(o.feeLeft)}</b></div></>}
        {V.money && <div><span>{t('terms')}<small>{o.terms ? termsText(app, o.terms) : t('termsNone')}</small></span></div>}
      </div>
      <Heading>{t('ownerLots')}</Heading>
      {lots.map((l) => <LotLine key={l.id} lot={l} named={false} />)}
      {!lots.length && <Empty>{t('tollNone')}</Empty>}
      {mayChange && (
        <>
          <Heading>{t(o.terms ? 'termsNew' : 'termsSet')}</Heading>
          <TermsForm key={o.terms?.id} now={o.terms} note={t(o.terms ? 'termsHint' : 'termsFirst')} onSave={(v) => setTerms(o.id, v, lots.filter((l) => !l.terms_id && !l.closed_at && !l._pending).map((l) => l.id))} />
          <Heading>{t('farmerEdit')}</Heading>
          <SaveForm name="owner" plain onSave={(v) => saveOwner(o.id, v)}>
            <Field name="name" label={t('tollOwner')} required maxLength={80} value={o.name} />
            <Pick name="kind" label={t('ownerKind')} value={o.kind} options={OWNER_KINDS.map((k) => [k, t('ownerKinds')[k]] as const)} />
            <Field name="phone" label={t('phoneL')} type="tel" maxLength={30} value={o.phone} />
            <button className="pill o" type="submit">{t('save')}</button>
          </SaveForm>
        </>
      )}
    </Page>
  );
}
