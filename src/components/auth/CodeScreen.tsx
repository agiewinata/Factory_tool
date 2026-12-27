'use client';

// After the password: the 6-digit code from the authenticator app, for people with 2-step login on.
import { useState, type FormEvent } from 'react';
import { signInWithCode } from '@/lib/login';
import { set, useBase } from '@/lib/store';
import Icon from '../ui/Icon';

export default function CodeScreen() {
  const { t } = useBase();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') || '');
    setBusy(true);
    // When the code is right this screen closes by itself, so the button only comes back after an error.
    try { await signInWithCode(code); } catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <div className="auth">
      <div className="brand"><Icon name="mill" />Giling</div>
      <h1 className="ttl">{t('pages')['two-step'][0]}</h1>
      <p className="lab">{t('mfaAsk')}</p>
      <form data-form="mfa" onSubmit={submit}>
        <label className="fld"><span>{t('mfaCode')}</span><input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus /></label>
        <p className="ferr" role="alert">{error}</p>
        <button className="pill k" type="submit" style={{ width: '100%' }} disabled={busy}>{t('signIn')}</button>
      </form>
      <p className="lab" style={{ marginTop: 18 }}>{t('mfaLost')}</p>
      <button className="swap" data-cancel-code style={{ marginTop: 10 }} onClick={() => set({ needCode: false })}>{t('cancel')}</button>
    </div>
  );
}
