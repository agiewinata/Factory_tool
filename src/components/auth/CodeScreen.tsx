'use client';

// After the password: the 6-digit code from the authenticator app, for people with 2-step login on.
import { signInWithCode } from '@/lib/login';
import { set, useBase } from '@/lib/store';
import { Field, PlainForm } from '../ui/Form';
import Brand from './Brand';

export default function CodeScreen() {
  const { t } = useBase();
  return (
    <div className="auth">
      <Brand />
      <h1>{t('pages')['two-step'][0]}</h1>
      <p className="lab">{t('mfaAsk')}</p>
      <PlainForm name="mfa" onSubmit={({ code }) => signInWithCode(code)} button={t('signIn')}>
        <Field name="code" label={t('mfaCode')} required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus />
      </PlainForm>
      <div className="links"><button className="link" data-cancel-code onClick={() => set({ needCode: false })}>{t('cancel')}</button></div>
      <p className="lab">{t('mfaLost')}</p>
    </div>
  );
}
