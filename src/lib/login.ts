// The forms for signing in, making an account, a new password, 2-step login, and starting a company.
// The routes under /api/auth answer them (src/server/login.ts). Each function throws an error whose message can be shown as it is.
import { errMsg, refuse, setAuthMode, toast } from './actions';
import { api } from './api';
import { enter, openNewOrg } from './session';
import { saved } from './storage';
import { getBase, set, type AuthMode } from './store';
import type { WordKey } from './i18n';
import type { Values } from '@/components/ui/Form';

const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);

const WORDS: Record<string, WordKey> = {
  INVALID_EMAIL_OR_PASSWORD: 'authErr', EMAIL_NOT_VERIFIED: 'notConfirmed', BANNED: 'noPermission', PASSWORD_TOO_SHORT: 'pwShort', INVALID_EMAIL: 'badValue',
  INVALID_TOKEN: 'linkOld', NO_MAIL: 'mailErr', INVALID_CODE: 'mfaWrong', INVALID_PASSWORD: 'pwWrong', too_many: 'tooMany',
};
/** The time to type the code is over, or there were too many wrong ones: start again with the password. */
const START_AGAIN = new Set(['INVALID_TWO_FACTOR_COOKIE', 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE']);

async function auth(path: string, body: Record<string, unknown>): Promise<any> {
  try { return await api(`auth/${path}`, { method: 'POST', body }); } catch (e: any) {
    if (START_AGAIN.has(e.code)) { set({ needCode: false }); setAuthMode('in', t('codeAgain')); }
    throw refuse(WORDS[e.code] ? String(t(WORDS[e.code])) : errMsg(e));
  }
}

/** The login of whoever signed out on this phone before is over; this one counts now. */
async function signedIn() {
  saved.remove('giling:signedout');
  await enter();
}

const FORMS: Record<AuthMode, (email: string, password: string) => Promise<void>> = {
  in: async (email, password) => {
    const { twoFactorRedirect } = await auth('sign-in/email', { email, password });
    if (twoFactorRedirect) set({ needCode: true }); // no login yet: the code comes first
    else await signedIn();
  },
  up: async (email, password) => {
    await auth('sign-up/email', { name: '', email, password });
    setAuthMode('in', t('checkMail'));
  },
  forgot: async (email) => {
    await auth('request-password-reset', { email });
    setAuthMode('in', t('linkSent'));
  },
  newpw: async (_, newPassword) => {
    await auth('reset-password', { token: getBase().S.resetToken, newPassword });
    set({ resetToken: '' });
    setAuthMode('in', t('pwChanged'));
  },
};
export async function submitAuth(v: Values) {
  const mode = getBase().S.authMode, email = (v.email || '').trim().toLowerCase();
  set({ authNote: '', ...(email ? { lastEmail: email } : {}) });
  if (mode !== 'forgot' && v.password.length < 8) throw refuse(t('pwShort'));
  await FORMS[mode](email, v.password);
}

// ------------------------------------------------------------ 2-step login

const digits = (typed: string) => typed.replace(/\D/g, '');

/** After the password: the 6-digit code finishes signing in. */
export async function signInWithCode(typed: string) {
  await auth('two-factor/verify-totp', { code: digits(typed) });
  await signedIn();
}
/** Reads whether this person has 2-step login on. With no signal it stays unknown. */
export async function loadTwoStep() {
  const session = await api('auth/get-session').catch(() => null);
  if (session?.user && !getBase().S.twoStep?.link) set({ twoStep: { on: !!session.user.twoFactorEnabled } });
}
/** Turning it on: the password gives a link for the authenticator app, and a first code from the app finishes it. */
export async function startTwoStep({ password }: Values) {
  const { totpURI } = await auth('two-factor/enable', { password });
  set({ twoStep: { on: false, link: totpURI } });
}
export async function confirmTwoStep({ code }: Values) {
  await auth('two-factor/verify-totp', { code: digits(code) });
  set({ twoStep: { on: true } });
  toast(t('mfaDone'));
}
export const cancelTwoStep = () => set({ twoStep: { on: false } });
export async function stopTwoStep({ password }: Values) {
  if (!confirm(t('mfaOffQ'))) return;
  await auth('two-factor/disable', { password });
  set({ twoStep: { on: false } });
  toast(t('mfaOffDone'));
}

// ------------------------------------------------------------ starting a company

/** Starts a company with its first mill. Throws what the server says. */
export async function startCompany(v: Values) {
  const { id } = await api('company', { method: 'POST', body: { name: v.org.trim(), mill: v.mill.trim(), capacity: Number(v.cap) } });
  await openNewOrg(id);
}
export async function startDemo() {
  const { makeDemo } = await import('./demo'); // the sample is big, and few people ask for it
  await openNewOrg(await makeDemo(getBase().S.lang));
}
