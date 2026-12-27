'use client';

// The first start: make a company with its first mill, or try it with sample data.
import { useState } from 'react';
import { errMsg, toast } from '@/lib/actions';
import { startCompany, startDemo } from '@/lib/login';
import { signOut } from '@/lib/session';
import { set, useBase } from '@/lib/store';
import { Decimal, Field, PlainForm } from '../ui/Form';
import Brand from './Brand';

export default function Setup() {
  const { S, t } = useBase(), more = S.orgs.length > 0; // someone who already has a company starts another one
  return (
    <div className="auth">
      <Brand />
      <div><h1>{more ? t('newOrg') : t('setupT')}</h1><p className="lab">{more ? t('newOrgS') : t('setupS')}</p></div>
      {/* When it works the new company opens, and this screen is gone. */}
      <PlainForm name="org" onSubmit={startCompany} button={t('create')}>
        <Field name="org" label={t('company')} required maxLength={120} hint={t('companyEg')} />
        <Field name="mill" label={t('millName')} required maxLength={80} hint={t('millEg')} />
        <Decimal name="cap" label={t('capT')} min={0.1} required value={50} />
      </PlainForm>
      {!more && <DemoButton />}
      {!more && <p className="lab">{t('invited')} <b>{S.email}</b></p>}
      <div className="links">
        {more && <button className="link" data-cancel-setup onClick={() => set({ setup: false })}>{t('cancel')}</button>}
        <button className="link" data-signout onClick={signOut}>{t('signOut')}</button>
      </div>
    </div>
  );
}

/** Makes a sample company to look around in. */
function DemoButton() {
  const { t } = useBase();
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { await startDemo(); } catch (err) { toast(errMsg(err)); setBusy(false); }
  };
  return <button className="btn wide" data-demo disabled={busy} onClick={make}>{busy ? t('demoMaking') : t('demo')}</button>;
}
