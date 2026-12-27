'use client';

// Signing in, making an account, "forgot password", and typing a new password.
import { setAuthMode } from '@/lib/actions';
import { submitAuth } from '@/lib/login';
import { useBase } from '@/lib/store';
import { Field, PlainForm } from '../ui/Form';
import { Note } from '../ui/Layout';
import Brand from './Brand';

export default function SignIn() {
  const { S, t } = useBase(), mode = S.authMode;
  if (S.notSetUp) return <div className="auth"><Brand /><Note tone="bad" icon="warning">{t('notConfigured')}</Note></div>;
  const [title, line, button] = t('auth')[mode];
  return (
    <div className="auth">
      <Brand />
      <div><h1>{title}</h1><p className="lab">{line}</p></div>
      <p className="good" id="auth-ok" role="status">{S.authNote}</p>
      <PlainForm key={`${mode}:${S.lang}`} name="auth" onSubmit={submitAuth} button={button}>
        {mode !== 'newpw' && <Field name="email" label={t('email')} type="email" required autoComplete="email" value={S.lastEmail} />}
        {mode !== 'forgot' && <Field name="password" label={mode === 'newpw' ? t('newPw') : t('password')} type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} hint={mode !== 'in' && t('pwHint')} />}
      </PlainForm>
      {mode !== 'newpw' && <Links />}
    </div>
  );
}

/** The other ways in, and the privacy page. */
function Links() {
  const { S: { authMode: mode }, t } = useBase();
  return (
    <div className="links">
      {mode !== 'in' && <button className="link" data-authmode="in" onClick={() => setAuthMode('in')}>{t('haveAcc')}</button>}
      {mode === 'in' && <button className="link" data-authmode="forgot" onClick={() => setAuthMode('forgot')}>{t('forgotQ')}</button>}
      {mode !== 'up' && <button className="link" data-authmode="up" onClick={() => setAuthMode('up')}>{t('noAcc')}</button>}
      <a className="link" href="/privasi.html" target="_blank" rel="noopener">{t('privacyL')}</a>
    </div>
  );
}
