// What every route does the same way: is it really our own page asking, who is signed in, how big may it be, and how to answer.
import { answerError, badRequest, failed, Refusal } from './errors';
import { signedIn } from './login';

export interface Person { id: string; email: string }
/** What a route gets to work with. */
export interface Ask { request: Request; query: URLSearchParams; params: Record<string, string>; person: Person }
type Context = { params: Promise<Record<string, string>> };

const KB = 1024;

/** A change must come from this app's own pages: another website cannot send one with someone's login. */
export function sameSite(request: Request) {
  if (request.method === 'GET') return;
  const origin = request.headers.get('origin');
  if (origin === null) return; // not a browser
  const own = [process.env.APP_URL && new URL(process.env.APP_URL).host, request.headers.get('x-forwarded-host') ?? request.headers.get('host')];
  if (URL.canParse(origin) && own.includes(new URL(origin).host)) return;
  console.error(`Refused a request from ${origin}: this app is ${own.filter(Boolean).join(' or ')}. If that is your own address, put it in APP_URL.`);
  throw new Refusal(403, 'other_site', 'this came from another website');
}

export const typeOf = (request: Request) => request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
/** Reads what was sent, and stops as soon as it is too big or of another kind. */
export async function readBody(request: Request, types: readonly string[], max: number): Promise<Buffer> {
  const tooBig = new Refusal(413, 'too_big', `at most ${Math.floor(max / 1000)} KB`);
  if (Number(request.headers.get('content-length')) > max) throw tooBig;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > max) throw tooBig;
    parts.push(part);
  }
  if (size && !types.includes(typeOf(request))) throw badRequest(`send ${types.join(' or ')}`);
  return Buffer.concat(parts);
}

/** The JSON that was sent. */
export async function readJsonBody(request: Request, max = 100 * KB): Promise<unknown> {
  const text = (await readBody(request, ['application/json'], max)).toString('utf8');
  try { return JSON.parse(text); } catch { throw badRequest('this is not JSON'); }
}

/** An id that was sent, checked before it goes anywhere. */
export function checkId(id: string | null | undefined, name: string): string {
  if (!id || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw badRequest(`${name} must be an id`);
  return id;
}
export const idFrom = (query: URLSearchParams, name: string): string => checkId(query.get(name), name);

/** Wraps a route: only for signed-in people, every error in the same shape. Answer with JSON text, an object or a whole Response. */
export const route = (run: (ask: Ask) => Promise<Response | string | object>) => async (request: Request, context: Context): Promise<Response> => {
  try {
    sameSite(request);
    const login = await signedIn(request.headers);
    if (!login) return answerError(401, { code: 'no_login', message: 'sign in first' });
    const answer = await run({ request, query: new URL(request.url).searchParams, params: await context.params, person: login.person });
    const response = answer instanceof Response ? answer
      : new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { headers: { 'content-type': 'application/json' } });
    response.headers.set('cache-control', 'no-store');
    response.headers.set('x-content-type-options', 'nosniff');
    for (const cookie of login.cookies) response.headers.append('set-cookie', cookie); // a login that is used stays good for longer
    return response;
  } catch (error) { return failed(error); }
};
