// Who is signed in. Better Auth does the work: accounts, passwords, email confirmation and 2-step login,
// kept in our own database (the "auth" tables, which the app's normal routes can never read).
import { networkInterfaces } from 'node:os';
import { after } from 'next/server';
import { betterAuth } from 'better-auth';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { pool } from './db';
import { sendMail } from './mail';
import { limitsOn } from './limits';
import { afterUserChange, beforeAuth, beforeSession } from './login-rules';

const HOUR = 3600, DAY = 24 * HOUR;
const dates = { createdAt: 'created_at', updatedAt: 'updated_at' };

/**
 * The app's own address, used in emails and to know which website may ask. Online that is APP_URL.
 * Without it: this computer, by the name localhost or by its own number on the Wi-Fi (for a phone), on any port.
 */
function ownAddress() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  const wifi = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((a) => a.family === 'IPv4').map((a) => a.address));
  return { allowedHosts: ['localhost', '127.0.0.1', ...wifi].flatMap((host) => [host, `${host}:*`]), protocol: 'http' as const };
}

const makeLogin = () => betterAuth({
  appName: 'Giling',
  baseURL: ownAddress(),
  secret: process.env.BETTER_AUTH_SECRET,
  database: pool(),
  telemetry: { enabled: false },
  logger: { level: 'error' },

  // Where everything is kept.
  user: {
    modelName: 'auth.users',
    fields: { emailVerified: 'email_verified', ...dates },
    additionalFields: { banned: { type: 'boolean', required: false, defaultValue: false, input: false } },
  },
  account: {
    modelName: 'auth.accounts',
    fields: {
      userId: 'user_id', accountId: 'account_id', providerId: 'provider_id', accessToken: 'access_token', refreshToken: 'refresh_token', idToken: 'id_token',
      accessTokenExpiresAt: 'access_token_expires_at', refreshTokenExpiresAt: 'refresh_token_expires_at', ...dates,
    },
  },
  verification: { modelName: 'auth.verifications', fields: { expiresAt: 'expires_at', ...dates } },
  // A login lasts 60 days and starts again each day it is used. It is looked up every time, so a login that was ended stops at once.
  session: {
    modelName: 'auth.sessions',
    fields: { userId: 'user_id', expiresAt: 'expires_at', ipAddress: 'ip_address', userAgent: 'user_agent', ...dates },
    expiresIn: 60 * DAY, updateAge: DAY, cookieCache: { enabled: false },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: true,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: HOUR,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url, token }) => sendMail(user.email, 'reset', `${new URL(url).origin}/?reset=${token}`),
    // The link came by email, so the address is theirs: confirmed as well.
    onPasswordReset: async ({ user }) => { await pool().query('update auth.users set email_verified = true where id = $1', [user.id]); },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true, // a lost or old email: signing in with the right password sends a new one
    autoSignInAfterVerification: false,
    expiresIn: DAY,
    sendVerificationEmail: ({ user, url, token }) =>
      sendMail(user.email, 'confirm', `${new URL(url).origin}/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent('/?confirmed=1')}`),
  },
  plugins: [twoFactor({
    issuer: 'Giling',
    trustDeviceMaxAge: 0, // always ask for the code
    schema: {
      user: { fields: { twoFactorEnabled: 'two_factor_enabled' } },
      twoFactor: { modelName: 'auth.two_factors', fields: { userId: 'user_id', backupCodes: 'backup_codes', failedVerificationCount: 'failed_verification_count', lockedUntil: 'locked_until' } },
    },
  })],

  hooks: { before: beforeAuth },
  databaseHooks: { user: { update: { after: afterUserChange } }, session: { create: { before: beforeSession } } },

  // Tries per device (by its internet address); login-rules.ts also counts tries per account.
  rateLimit: {
    enabled: limitsOn, storage: 'database', modelName: 'auth.rate_limits', fields: { lastRequest: 'last_request' }, window: 60, max: 100,
    customRules: {
      '/get-session': false,
      '/sign-in/email': { window: 60, max: 10 },
      '/two-factor/*': { window: 60, max: 10 },
      '/sign-up/email': { window: 600, max: 10 },
      '/request-password-reset': { window: 600, max: 5 },
    },
  },
  advanced: {
    cookiePrefix: 'giling',
    database: { generateId: 'uuid', joins: true, validateSchema: process.env.NODE_ENV !== 'production' }, // compares the tables with what it expects, while you work on the app
    backgroundTasks: { handler: (work) => after(work) }, // emails go out after the answer, so how long it took tells nothing
  },
});

let made: ReturnType<typeof makeLogin> | undefined;
/** Made when first needed, so the app can be built without a database. */
export const login = () => (made ??= makeLogin());

/** Who is asking, or null. `cookies`: what the browser must get back when the login was just made to last longer (`renew`). */
export async function signedIn(headers: Headers, renew = true) {
  const { headers: out, response: found } = await login().api.getSession({ headers, query: { disableRefresh: !renew }, returnHeaders: true });
  if (!found) return null;
  if (found.user.banned) { // their logins end here, whichever route they try
    await pool().query('delete from auth.sessions where user_id = $1', [found.user.id]);
    return null;
  }
  return { person: { id: found.user.id, email: found.user.email.toLowerCase() }, cookies: out.getSetCookie() };
}
