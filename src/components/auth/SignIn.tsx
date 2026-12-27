'use client';

// Signing in, making an account, "forgot password", and typing a new password.
import { useEffect, useState, type FormEvent } from 'react';
import { set, useBase } from '@/lib/store';
import { setAuthMode } from '@/lib/actions';
import { submitAuth } from '@/lib/saves';
import * as db from '@/lib/db';
import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import type { Values } from '../ui/Form';

export default function SignIn() {
  const { S, t } = useBase();
  // The green line ("check your email") was written in the old language, so it goes when the language changes or this screen closes.
  useEffect(() => () => set({ authNote: '' }), [S.lang]);
  return (
    <div className="auth">
      <div className="brand"><Icon name="mill" />Giling</div>
      {db.configured
        ? <><Title /><AuthForm key={`${S.authMode}:${S.lang}`} />{S.authMode !== 'newpw' && <Links />}</>
        : <p className="ferr">{t('notConfigured')}</p>}
      <LangSwitch style={{ marginTop: 28 }} />
    </div>
  );
}

function Title() {
  const { S, t } = useBase();
  const title = { in: t('signIn'), up: t('signUp'), forgot: t('forgotT'), newpw: t('newPwT') }[S.authMode];
  const sub = { in: t('authSub'), up: t('authSub'), forgot: t('forgotS'), newpw: t('newPwS') }[S.authMode];
  return <><h1 className="ttl">{title}</h1><p className="lab">{sub}</p></>;
}

/** The email and password boxes, with a red line for what went wrong and a green one for what was done. */
function AuthForm() {
  const { S, t } = useBase();
  const mode = S.authMode;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget).entries()) as Values;
    setError('');
    setBusy(true);
    try { await submitAuth(values); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const button = { in: t('signIn'), up: t('signUp'), forgot: t('sendLink'), newpw: t('saveSet') }[mode];
  return (
    <form data-form="auth" onSubmit={submit}>
      {mode !== 'newpw' && (
        <label className="fld"><span>{t('email')}</span><input name="email" type="email" required autoComplete="email" defaultValue={S.lastEmail} /></label>
      )}
      {mode !== 'forgot' && (
        <label className="fld"><span>{mode === 'newpw' ? t('newPw') : t('password')}</span><input name="password" type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
      )}
      <p className="ferr" id="auth-err" role="alert">{error}</p>
      <p className="fok" id="auth-ok" role="status">{S.authNote}</p>
      <button className="pill k" type="submit" style={{ width: '100%' }} disabled={busy}>{button}</button>
    </form>
  );
}

/** The other ways in, and the privacy page. */
function Links() {
  const { S, t } = useBase();
  const mode = S.authMode;
  return (
    <div className="alinks">
      {mode !== 'in' && <button className="swap" data-authmode="in" onClick={() => setAuthMode('in')}>{t('haveAcc')}</button>}
      {mode !== 'up' && <button className="swap" data-authmode="up" onClick={() => setAuthMode('up')}>{t('noAcc')}</button>}
      {mode === 'in' && <button className="swap" data-authmode="forgot" onClick={() => setAuthMode('forgot')}>{t('forgotQ')}</button>}
      <a className="swap" href="privasi.html" target="_blank" rel="noopener">{t('privacyL')}</a>
    </div>
  );
}
