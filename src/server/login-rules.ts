// The app's own rules on top of Better Auth.
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { pool } from './db';
import { tooMany } from './limits';
import { canMail } from './mail';

const MAILS = new Set(['/sign-up/email', '/request-password-reset', '/send-verification-email']);

/** Runs before every login request. */
export const beforeAuth = createAuthMiddleware(async (ctx) => {
  const email = String(ctx.body?.email ?? '').trim().toLowerCase();
  // Said for every address alike, so it tells nothing about who has an account.
  if (MAILS.has(ctx.path) && !canMail()) throw new APIError('INTERNAL_SERVER_ERROR', { code: 'NO_MAIL', message: 'This server cannot send email yet' });

  // Guessing one person's password from many places at once.
  if (ctx.path === '/sign-in/email' && await tooMany(`sign-in|${email}`, 30, 600)) {
    throw new APIError('TOO_MANY_REQUESTS', { code: 'TOO_MANY', message: 'Too many tries. Wait a few minutes.' });
  }
  // Signing up again before confirming starts over: only the newest email works, with the password typed last.
  // So nobody can claim a colleague's address first and have them confirm a password they never chose.
  if (ctx.path === '/sign-up/email' && String(ctx.body?.password ?? '').length >= 8) {
    await pool().query('delete from auth.users where email = $1 and not email_verified', [email]);
  }
});

/** A banned person gets no new login, not with the password and not with the 6-digit code. */
export async function beforeSession({ userId }: { userId: string }) {
  const { rows } = await pool().query<{ banned: boolean }>('select banned from auth.users where id = $1', [userId]);
  if (rows[0]?.banned) throw new APIError('FORBIDDEN', { code: 'BANNED', message: 'This account is closed' });
  // A good moment to clear away what is over: old counts of tries, and logins that ran out.
  await pool().query('delete from auth.rate_limits where last_request < $1', [Date.now() - 24 * 3600_000]);
  await pool().query('delete from auth.sessions where expires_at < now()');
}

/** Turning 2-step login on signs out every other phone and computer (this one gets a new login right after). */
export async function afterUserChange(user: { id: string; twoFactorEnabled?: unknown }, ctx: { path?: string } | null) {
  if (ctx?.path === '/two-factor/verify-totp' && user.twoFactorEnabled) await pool().query('delete from auth.sessions where user_id = $1', [user.id]);
}
