'use client';

// The first start: make a company with its first mill, or try it with sample data.
import { useState, type FormEvent } from 'react';
import { set, useBase } from '@/lib/store';
import { errMsg, toast } from '@/lib/actions';
import { startCompany, startDemo } from '@/lib/login';
import { signOut } from '@/lib/session';
import Icon from '../ui/Icon';
import type { Values } from '../ui/Form';

export default function Setup() {
  const { S, t } = useBase();
  return (
    <div className="auth">
      <div className="brand"><Icon name="mill" />Giling</div>
      <h1 className="ttl">{t('setupT')}</h1>
      <p className="lab">{t('setupS')}</p>
      <CompanyForm />
      <DemoButton />
      <p className="lab" style={{ marginTop: 22 }}>{t('invited')} <b>{S.email}</b></p>
      {S.orgs.length > 0 && <button className="swap" data-cancel-setup style={{ marginTop: 14 }} onClick={() => set({ setup: false })}>{t('cancel')}</button>}
      <button className="swap" data-signout style={{ marginTop: 14 }} onClick={signOut}>{t('signOut')}</button>
    </div>
  );
}

function CompanyForm() {
  const { t } = useBase();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget).entries()) as Values;
    setBusy(true);
    // When it works the new company opens, so the button only comes back after an error.
    try { await startCompany(values); } catch (err) { setError(errMsg(err)); setBusy(false); }
  };
  return (
    <form data-form="org" onSubmit={submit}>
      <label className="fld"><span>{t('company')}</span><input name="org" required maxLength={120} placeholder="PB Sumber Rejeki" /></label>
      <label className="fld"><span>{t('millName')}</span><input name="mill" required maxLength={80} placeholder="Karawang" /></label>
      <label className="fld"><span>{t('capT')}</span><input name="cap" type="number" inputMode="decimal" step="any" min="0.1" required defaultValue="50" /></label>
      <p className="ferr" id="org-err" role="alert">{error}</p>
      <button className="pill k" type="submit" style={{ width: '100%' }} disabled={busy}>{t('create')}</button>
    </form>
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
  return <button className="pill o" data-demo style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={make}>{busy ? t('demoMaking') : t('demo')}</button>;
}
