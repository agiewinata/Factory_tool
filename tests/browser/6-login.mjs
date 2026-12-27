// Logins: 2-step login, a stranger, a forgotten password, and what is left on the phone after signing out.
import assert from 'node:assert/strict';
import { totp } from '../totp.js';
import { anyoneMayStart, APP, box, go, mail, open, see, shot, signIn, signOut, signUp, step, submit, text, PASSWORD } from './helpers.mjs';
import { ownersPhone } from './people.mjs';

const NEW_PASSWORD = 'new-password-456';

export default async function login() {
  const p = await ownersPhone();
  await step('2-step login: once on, a password alone opens nothing, and the code lets the owner in', async () => {
    await go(p, 'two-step');
    await submit(p, 'mfastart', { password: PASSWORD });
    await p.waitForSelector('#p-two-step svg.qr path');
    const secret = await text(p, '#p-two-step code.sec-key');
    await submit(p, 'mfaon', { code: totp(secret) });
    await p.waitForSelector('form[data-form=mfaoff]');
    await shot(p, '60-two-step-on');
    await signOut(p);
    await signIn(p, 'owner');
    await p.waitForSelector('form[data-form=mfa]');
    assert.equal(await p.locator('#P').count(), 0, 'company data shown before the code');
    assert.equal(await p.evaluate(async () => (await fetch('/api/me')).status), 401, 'the server also waits for the code');
    await shot(p, '61-two-step-code');
    await submit(p, 'mfa', { code: '000000' });
    await see(p, '#A .err', /Kode salah/);
    // A fresh code, from the next 30 seconds, as the phone app would show.
    await p.waitForTimeout(30000 - (Date.now() % 30000) + 500);
    await submit(p, 'mfa', { code: totp(secret) });
    await p.waitForSelector('#p-home h1, #p-settings h1');
    await go(p, 'two-step');
    await submit(p, 'mfaoff', { password: PASSWORD });
    await p.waitForSelector('form[data-form=mfastart]');
  });
  await step('a stranger who signs up is told to ask the owner, and cannot start a company', async () => {
    await anyoneMayStart(false);
    const z = await open();
    await signUp(z, 'stranger');
    await submit(z, 'org', { org: 'Bukan punya saya', mill: 'X' });
    await see(z, 'form[data-form=org] .err', /belum bisa membuat perusahaan/);
    await z.context().close();
    await anyoneMayStart(true);
  });
  await step('forgot password: the link in the email sets a new one, and the old one stops working', async () => {
    const q = await open();
    await q.goto(APP);
    await q.click('[data-authmode=forgot]');
    await submit(q, 'auth', { email: mail('owner') });
    await see(q, '#auth-ok', /tautannya sudah dikirim/);
    await shot(q, '62-forgot');
    await q.goto(await box.link(mail('owner'), 'reset='));
    await see(q, '#A h1', /Kata sandi baru/);
    await submit(q, 'auth', { password: NEW_PASSWORD });
    await see(q, '#auth-ok', /sudah diganti/);
    await signIn(q, 'owner', PASSWORD);
    await see(q, 'form[data-form=auth] .err', /\S/);
    await signIn(q, 'owner', NEW_PASSWORD);
    await q.waitForSelector('#p-home h1');
    await q.context().close();
  });
  await step('a new password also signs out the other phones, and nothing of the company stays there', async () => {
    await p.reload();
    await p.waitForSelector('form[data-form=auth]');
    await signIn(p, 'owner', NEW_PASSWORD);
    await p.waitForSelector('#p-two-step h1, #p-home h1');
    await signOut(p);
    const left = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('giling:data:') || k === 'giling:me'));
    assert.deepEqual(await left(), [], 'sign-out leaves company data on the phone');
    await p.waitForFunction(async () => (await fetch('/api/me')).status === 401); // the login is over on the server too
  });
}
