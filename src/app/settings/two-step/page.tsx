'use client';

// 2-step login: a 6-digit code from an authenticator app, on top of the password.
import { useEffect, type ReactNode } from 'react';
import { Field, SaveForm, type Values } from '@/components/ui/Form';
import Page from '@/components/ui/Page';
import { cancelTwoStep, confirmTwoStep, loadTwoStep, startTwoStep, stopTwoStep } from '@/lib/login';
import { qrPath } from '@/lib/qr';
import { useApp } from '@/lib/store';

export default function TwoStepPage() {
  const { S, data } = useApp();
  const { twoStep } = S;
  // Reads whether it is on. With no signal it stays unknown, so it tries again when something changes.
  useEffect(() => { if (!twoStep) loadTwoStep(); }, [twoStep, data, S.online]);
  return <Page name="two-step"><div data-mfa>{!twoStep ? <p className="lab">…</p> : twoStep.link ? <ScanAndConfirm link={twoStep.link} /> : <Switch on={twoStep.on} />}</div></Page>;
}

/** Turning it on or off, with the password to be sure it is really this person. */
function Switch({ on }: { on: boolean }) {
  const { S, t } = useApp();
  return (
    <>
      <p className="lab">{on ? <><b className="pos">{t('mfaOn')}</b> {t('mfaOnS')}</> : t('mfaS')}</p>
      <PlainForm key={String(on)} name={on ? 'mfaoff' : 'mfastart'} onSave={on ? stopTwoStep : startTwoStep}>
        <input type="hidden" name="username" autoComplete="username" value={S.email} readOnly />
        <Field name="password" label={t('mfaPw')} type="password" required autoComplete="current-password" />
        <button className="pill o" type="submit">{on ? t('mfaOffBtn') : t('mfaStart')}</button>
      </PlainForm>
    </>
  );
}

/** Scan the picture with the app on the phone, then type the code it shows. */
function ScanAndConfirm({ link }: { link: string }) {
  const { t } = useApp();
  const { size, path } = qrPath(link);
  return (
    <>
      <p className="lab">{t('mfaScan')}</p>
      <svg className="qr" role="img" aria-label="QR" viewBox={`0 0 ${size} ${size}`} width="180" height="180"><path d={path} fill="#000" /></svg>
      <p className="lab">{t('mfaKey')} <code className="sec-key">{new URL(link).searchParams.get('secret')}</code></p>
      <PlainForm name="mfaon" onSave={confirmTwoStep}>
        <Field name="code" label={t('mfaCode')} required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" />
        <button className="pill k" type="submit">{t('mfaConfirm')}</button>{' '}
        <button className="swap" type="button" data-mfacancel onClick={cancelTwoStep}>{t('cancel')}</button>
      </PlainForm>
    </>
  );
}

/** These forms say themselves what happened, so SaveForm's own "Saved" stays out of it. */
const PlainForm = ({ name, onSave, children }: { name: string; onSave: (v: Values) => Promise<void>; children: ReactNode }) => (
  <SaveForm name={name} plain style={{ marginTop: 10 }} onSave={async (v) => { await onSave(v); return 'done'; }}>{children}</SaveForm>
);
