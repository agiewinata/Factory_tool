'use client';

// 2-step login: a 6-digit code from an authenticator app, on top of the password.
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/lib/store';
import { toast } from '@/lib/actions';
import { cancelMfa, checkCode, loadMfa, startMfa, stopMfa } from '@/lib/saves';

export default function TwoStep() {
  const { S, data, t } = useApp();
  const { mfa } = S;
  // Reads whether it is on. With no signal it stays unknown, so it tries again when something changes.
  useEffect(() => { if (!mfa) loadMfa(); }, [mfa, data, S.online]);
  return (
    <div className="set" data-mfa>
      <h2 className="sec">{t('mfaT')}</h2>
      {!mfa ? <p className="lab">…</p>
        : mfa.on ? <On id={mfa.on.id} />
          : mfa.enroll ? <ScanAndConfirm qr={mfa.enroll.qr} secret={mfa.enroll.secret} />
            : <Off />}
    </div>
  );
}

function On({ id }: { id: string }) {
  const { t } = useApp();
  return (
    <>
      <p className="lab"><b className="pos">{t('mfaOn')}</b> {t('mfaOnS')}</p>
      <button className="pill o" data-mfaoff={id} style={{ marginTop: 10 }} onClick={() => stopMfa(id)}>{t('mfaOffBtn')}</button>
    </>
  );
}

function Off() {
  const { t } = useApp();
  return (
    <>
      <p className="lab">{t('mfaS')}</p>
      <button className="pill o" data-mfastart style={{ marginTop: 10 }} onClick={startMfa}>{t('mfaStart')}</button>
    </>
  );
}

/** Turning it on: scan the picture with the app on the phone, then type the code it shows. */
function ScanAndConfirm({ qr, secret }: { qr: string; secret: string }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const confirmCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') || '');
    setBusy(true);
    try { await checkCode(code, 'mfaon'); } catch (err) { toast((err as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <p className="lab">{t('mfaScan')}</p>
      <img className="qr" alt="QR" src={qr} width="180" height="180" />
      <p className="lab">{t('mfaKey')} <code className="sec-key">{secret}</code></p>
      <form data-form="mfaon" onSubmit={confirmCode}>
        <label className="fld"><span>{t('mfaCode')}</span><input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" /></label>
        <button className="pill k" type="submit" disabled={busy}>{t('mfaConfirm')}</button>{' '}
        <button className="swap" type="button" data-mfacancel onClick={cancelMfa}>{t('cancel')}</button>
      </form>
    </>
  );
}
