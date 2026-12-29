// The login routes under /api/auth, with the same checks and error shape as every other route.
import { answerError, failed } from './errors';
import { readBody, sameSite } from './http';
import { login, signedIn } from './login';
import { pool } from './db';

/** Only what the app uses is open. */
const OPEN = new Set([
  'POST sign-up/email', 'POST sign-in/email', 'POST sign-out', 'GET get-session', 'GET verify-email', 'POST send-verification-email',
  'POST request-password-reset', 'POST reset-password', 'POST two-factor/enable', 'POST two-factor/verify-totp', 'POST two-factor/disable',
]);

/** A database that is away answers 503 (try again later), like everywhere else. */
async function broken(): Promise<Response> {
  await pool().query('select 1');
  return failed(new Error('Better Auth failed, see above'));
}

export async function authRoute(request: Request, { params }: { params: Promise<{ all: string[] }> }): Promise<Response> {
  try {
    const path = (await params).all.join('/');
    if (!OPEN.has(`${request.method} ${path}`)) return answerError(404, { code: 'not_found', message: 'no such route' });
    sameSite(request);
    await signedIn(request.headers, false); // ends the logins of a banned person first
    const body = request.method === 'GET' ? undefined : (await readBody(request, ['application/json'], 10_000)).toString('utf8') || '{}';
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    if (body) headers.set('content-type', 'application/json');

    const answer = await login().handler(new Request(request.url, { method: request.method, headers, body }));
    if (answer.status === 429) return answerError(429, { code: 'too_many', message: 'too many tries, wait a moment' });
    if (answer.status >= 500 && !(await answer.clone().text()).includes('NO_MAIL')) return await broken();
    answer.headers.set('cache-control', 'no-store');
    return answer;
  } catch (error) { return failed(error); }
}
