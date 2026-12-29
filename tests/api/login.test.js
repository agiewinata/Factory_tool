// Signing up, confirming, signing in, a new password and 2-step login, against the running app.
// Needs: the app at APP_URL (or http://localhost:5173), and in .env its DATABASE_URL and SMTP_URL=smtp://127.0.0.1:5299 (this test reads the emails there).
// RATE_LIMITS=off must not be set: the last tests check the limits.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { APP, PASSWORD, Person, company, someone, sql, uuid, finish } from './api-help.js';
import { openMailbox } from './mailbox.js';
import { totp } from '../totp.js';

let box;
before(async () => { box = await openMailbox(); });
after(async () => { await box.close(); await finish(); });

const signUp = (who, password = PASSWORD, extra = {}) => who.post('/api/auth/sign-up/email', { name: '', email: who.email, password, ...extra });
const newPerson = (name) => new Person(`${name}.${uuid().slice(0, 8)}@giling.test`);
const isOut = async (who, why) => {
  assert.equal((await who.get('/api/me')).status, 401, why);
  assert.equal((await who.get('/api/auth/get-session')).data, null, why);
};
const isIn = async (who) => {
  const { status, data } = await who.get('/api/me');
  assert.equal(status, 200);
  assert.equal(data.user.email, who.email);
};
/** Turns 2-step login on and gives back the secret. */
async function twoStepOn(who) {
  const on = await who.post('/api/auth/two-factor/enable', { password: PASSWORD });
  assert.equal(on.status, 200);
  const secret = new URL(on.data.totpURI).searchParams.get('secret');
  assert.match(on.data.totpURI, /^otpauth:\/\/totp\/Giling:/);
  assert.equal((await who.post('/api/auth/two-factor/verify-totp', { code: totp(secret) })).status, 200);
  return secret;
}

test('sign up, confirm by email, sign in, sign out', async () => {
  const who = newPerson('new');
  const up = await signUp(who);
  assert.equal(up.status, 200);
  assert.equal(up.data.token, null);
  await isOut(who, 'nobody is signed in before confirming');
  const early = await who.signIn();
  assert.deepEqual([early.status, early.data.code], [403, 'EMAIL_NOT_VERIFIED']);
  await isOut(who, 'a right password alone is not enough before confirming');

  await box.link(who.email, '/api/auth/verify-email?token=');
  const link = await box.link(who.email, '/api/auth/verify-email?token='); // signing in too early sent a second one
  assert.ok(link.startsWith(APP), link);
  const confirmed = await who.get(link);
  assert.deepEqual([confirmed.status, confirmed.headers.get('location')], [302, '/?confirmed=1']);
  await isOut(who, 'confirming does not sign in by itself');
  assert.equal((await who.get(link)).headers.get('location'), '/?confirmed=1', 'the link may be opened twice');
  assert.match((await who.get(link.replace('token=', 'token=x'))).headers.get('location'), /^\/\?confirmed=1&error=INVALID_TOKEN$/);

  const ok = await who.signIn();
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.email, who.email);
  assert.match(ok.headers.getSetCookie().find((c) => c.includes('session_token')), /HttpOnly/i);
  assert.match(ok.headers.getSetCookie().find((c) => c.includes('session_token')), /SameSite=Lax/i);
  assert.match(ok.headers.getSetCookie().find((c) => c.includes('session_token')), /Max-Age=5184000/i);
  const session = await who.get('/api/auth/get-session');
  assert.equal(session.data.user.email, who.email);
  assert.equal(session.data.user.twoFactorEnabled, false);
  await isIn(who);
  const old = new Map(who.cookies);
  assert.equal((await who.post('/api/auth/sign-out', {})).status, 200);
  who.cookies = old;
  await isOut(who, 'the old cookie is dead after signing out');
});

test('signing up never tells who has an account', async () => {
  const known = await someone('known'), before = await sql('select password from auth.accounts where user_id = $1', [known.id]);
  const a = await signUp(newPerson('fresh')), again = new Person(known.email);
  const b = await signUp(again, 'another password');
  assert.equal(a.status, b.status);
  assert.deepEqual(Object.keys(a.data.user), Object.keys(b.data.user));
  assert.deepEqual([a.data.token, a.data.user.emailVerified, b.data.token, b.data.user.emailVerified], [null, false, null, false]);
  assert.notEqual(b.data.user.id, known.id);
  assert.deepEqual(await sql('select password from auth.accounts where user_id = $1', [known.id]), before, 'the password stays');
  assert.equal(box.count(known.email), 1, 'only the first sign-up sent an email');

  const [no, yes] = [new Person('nobody@giling.test'), new Person(known.email)];
  const wrong = [await no.signIn('wrong password'), await yes.signIn('wrong password')];
  assert.deepEqual([wrong[0].status, wrong[0].data], [401, wrong[1].data]);
  const reset = [await no.post('/api/auth/request-password-reset', { email: no.email }), await yes.post('/api/auth/request-password-reset', { email: yes.email })];
  assert.deepEqual([reset[0].status, reset[0].data], [200, reset[1].data]);
});

test('a colleague cannot claim an invited address first', async () => {
  const { owner, org, mill } = await company('Klaim');
  const thief = newPerson('invited'), staff = new Person(thief.email);
  await owner.post('/api/team', { org_id: org, email: thief.email, role: 'manager', mill_id: mill });
  await signUp(thief, 'password of the thief', { emailVerified: true, email_verified: true });
  assert.equal((await thief.signIn('password of the thief')).data.code, 'EMAIL_NOT_VERIFIED');
  await isOut(thief, 'an unconfirmed sign-up opens nothing');
  const links = [await box.link(thief.email), await box.link(thief.email)]; // one for signing up, one for signing in too early
  // The real person signs up: the thief's link and password stop working.
  await signUp(staff);
  const second = await box.link(staff.email, 'verify-email');
  for (const link of links) assert.match((await staff.get(link)).headers.get('location'), /error=INVALID_TOKEN/);
  assert.equal((await staff.get(second)).headers.get('location'), '/?confirmed=1');
  assert.equal((await thief.signIn('password of the thief')).status, 401);
  assert.equal((await staff.signIn()).status, 200);
  assert.equal((await staff.get('/api/me')).data.mine[0].role, 'manager');
});

test('bad sign-ups are refused', async () => {
  const short = await signUp(newPerson('short'), '1234567');
  assert.deepEqual([short.status, short.data.code], [400, 'PASSWORD_TOO_SHORT']);
  assert.equal((await signUp(new Person('not an address'))).status, 400);
  const sly = newPerson('field');
  await signUp(sly, PASSWORD, { emailVerified: true, email_verified: true, twoFactorEnabled: true, banned: true, id: uuid() });
  assert.deepEqual(await sql('select email_verified, two_factor_enabled, banned from auth.users where email = $1', [sly.email]),
    [{ email_verified: false, two_factor_enabled: false, banned: false }], 'nobody sets these themselves');
});

test('a new password by email signs out everywhere', async () => {
  const phone = await someone('reset'), computer = new Person(phone.email);
  await computer.signIn();
  await isIn(computer);
  await new Person().post('/api/auth/request-password-reset', { email: phone.email });
  const link = new URL(await box.link(phone.email, '/?reset='));
  assert.equal(link.origin, APP);
  const token = link.searchParams.get('reset'), anyone = new Person(phone.email);
  assert.equal((await anyone.post('/api/auth/reset-password', { token, newPassword: 'short' })).data.code, 'PASSWORD_TOO_SHORT');
  assert.equal((await anyone.post('/api/auth/reset-password', { token: 'x' + token, newPassword: 'sandi baru 456' })).data.code, 'INVALID_TOKEN');
  assert.deepEqual((await anyone.post('/api/auth/reset-password', { token, newPassword: 'sandi baru 456' })).data, { status: true });
  assert.equal((await anyone.post('/api/auth/reset-password', { token, newPassword: 'sandi lagi 789' })).data.code, 'INVALID_TOKEN', 'works once');
  await isOut(phone, 'signed out by the new password');
  await isOut(computer, 'signed out by the new password');
  assert.equal((await phone.signIn()).status, 401, 'the old password is dead');
  assert.equal((await phone.signIn('sandi baru 456')).status, 200);
});

test('2-step login: on, needed at every sign-in, and off again', async () => {
  const phone = await someone('totp'), computer = new Person(phone.email), old = new Person(phone.email);
  await computer.signIn();
  assert.deepEqual((await phone.post('/api/auth/two-factor/enable', { password: 'wrong password' })).data.code, 'INVALID_PASSWORD');
  const start = await phone.post('/api/auth/two-factor/enable', { password: PASSWORD });
  assert.equal((await phone.post('/api/auth/two-factor/verify-totp', { code: '000000' })).data.code, 'INVALID_CODE');
  assert.equal((await old.signIn()).data.twoFactorRedirect, undefined, 'not on until a code was right');
  old.cookies = new Map(phone.cookies);
  const secret = await twoStepOn(phone); // starting over gives a new secret
  assert.notEqual(secret, new URL(start.data.totpURI).searchParams.get('secret'));
  await isIn(phone);
  await isOut(computer, 'other devices are signed out');
  await isOut(old, 'the login from before is dead');
  assert.equal((await phone.get('/api/auth/get-session')).data.user.twoFactorEnabled, true);

  const half = await computer.signIn();
  assert.deepEqual([half.status, half.data.twoFactorRedirect], [200, true]);
  assert.equal(half.data.token, undefined);
  await isOut(computer, 'a password alone opens nothing');
  assert.equal((await computer.post('/api/auth/two-factor/disable', { password: PASSWORD })).status, 401);
  assert.equal((await computer.post('/api/auth/two-factor/enable', { password: PASSWORD })).status, 401);
  assert.equal((await computer.post('/api/auth/two-factor/verify-totp', { code: '123456' })).status, 401);
  await isOut(computer, 'a wrong code opens nothing');
  const done = await computer.post('/api/auth/two-factor/verify-totp', { code: totp(secret), trustDevice: true });
  assert.equal(done.status, 200);
  await isIn(computer);
  await isIn(phone);
  await computer.post('/api/auth/sign-out', {});
  assert.equal((await computer.signIn()).data.twoFactorRedirect, true, 'no device skips the code');
  assert.equal((await new Person().post('/api/auth/two-factor/verify-totp', { code: totp(secret) })).status, 401, 'a code without the password step');

  assert.equal((await phone.post('/api/auth/two-factor/disable', { password: PASSWORD })).status, 200);
  await isIn(phone);
  assert.equal((await new Person(phone.email).signIn()).data.twoFactorRedirect, undefined);
});

test('a banned person is out at once and cannot come back', async () => {
  const who = await someone('banned'), kept = new Map(who.cookies);
  await sql('update auth.users set banned = true where id = $1', [who.id]);
  assert.equal((await who.get('/api/me')).status, 401);
  assert.equal((await sql('select 1 from auth.sessions where user_id = $1', [who.id])).length, 0);
  who.cookies = kept;
  await isOut(who, 'banned');
  const again = await who.signIn();
  assert.deepEqual([again.status, again.data.code], [403, 'BANNED']);
  // Through the login routes only, with a session from before.
  const other = await someone('banned2');
  await sql('update auth.users set banned = true where id = $1', [other.id]);
  assert.equal((await other.post('/api/auth/two-factor/enable', { password: PASSWORD })).status, 401);
});

test('a used login lasts longer, an old one ends', async () => {
  const who = await someone('renew'), days = (n) => sql(`update auth.sessions set expires_at = now() + make_interval(days => $2::int) where user_id = $1`, [who.id, n]);
  await days(30);
  const answer = await who.get('/api/me');
  assert.match(answer.headers.getSetCookie()[0], /Max-Age=5184000/, 'the cookie is renewed with it');
  assert.ok((await sql(`select 1 from auth.sessions where user_id = $1 and expires_at > now() + interval '59 days'`, [who.id])).length);
  await days(-1);
  await isOut(who, 'expired');
});

test('guessing a password is slowed down', async () => {
  const { email } = await someone('guess'), thief = new Person(email), answers = [];
  for (let i = 0; i < 14; i++) answers.push(await thief.signIn(`guess number ${i}`));
  assert.deepEqual(answers.slice(0, 10).map((a) => a.status), Array(10).fill(401));
  assert.deepEqual(answers.slice(10).map((a) => [a.status, a.data.code]), Array(4).fill([429, 'too_many']));
  assert.equal((await thief.signIn()).status, 429, 'the right one has to wait too');
  // From a new address every time: counted per account.
  let last;
  for (let i = 0; i < 25; i++) last = await new Person(email).signIn('another guess');
  assert.equal(last.status, 429);
});

test('guessing the 6-digit code ends the sign-in', async () => {
  const owner = await someone('codes'), secret = await twoStepOn(owner), thief = new Person(owner.email);
  await thief.signIn();
  const tries = [];
  for (let i = 0; i < 6; i++) tries.push((await thief.post('/api/auth/two-factor/verify-totp', { code: String(100000 + i) })).data.code);
  assert.deepEqual(tries, [...Array(5).fill('INVALID_CODE'), 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE']);
  assert.equal((await thief.post('/api/auth/two-factor/verify-totp', { code: totp(secret) })).data.code, 'INVALID_TWO_FACTOR_COOKIE', 'the password is needed again');
  await isOut(thief, 'no code, no login');
});

test('only the login routes the app uses are open', async () => {
  const who = await someone('routes');
  for (const [method, path] of [['POST', 'update-user'], ['POST', 'change-email'], ['POST', 'delete-user'], ['GET', 'list-sessions'], ['POST', 'sign-in/social'], ['POST', 'two-factor/send-otp'],
    ['POST', 'two-factor/verify-backup-code'], ['GET', 'error'], ['GET', 'ok'], ['POST', 'get-session'], ['GET', 'reset-password/abc?callbackURL=https://evil.test']]) {
    assert.equal((await who.ask(method, `/api/auth/${path}`, method === 'GET' ? undefined : {})).status, 404, path);
  }
  assert.equal((await who.get('/api/auth/verify-email?token=x&callbackURL=https://evil.test')).status, 403, 'no jumping to another website');
  assert.equal((await who.post('/api/auth/request-password-reset', { email: who.email, redirectTo: 'https://evil.test' })).status, 403);
});
