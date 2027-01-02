// Asking the server. Every request of the app goes through api(): the answer comes back, or an error with
// the server's code and hint (lib/actions.ts turns those into words). The routes themselves are in src/app/api.

/** The demo with the sample mill (npm run demo); false in the real app. */
export const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === '1';

export interface Ask {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** What goes after the ? in the address. */
  query?: Record<string, string | undefined>;
  /** Sent as JSON, or as it is when it is a file. */
  body?: unknown;
  /** The key of a scale, which has no login. */
  key?: string;
}
export type Answerer = (path: string, ask: Ask) => Promise<any>;

/** An error with the server's own code. Without a status the server was never reached. */
export const problem = (status: number, { code, message, hint }: { code?: string; message?: string; hint?: string } = {}) =>
  Object.assign(new Error(message || 'the server could not be reached'), { status, code, hint });

const LONGEST_WAIT = 60_000;
let onNoLogin = () => {};
/** lib/session.ts says what to do when the server no longer knows this login. */
export const whenLoginEnds = (run: () => void): void => { onNoLogin = run; };

async function overNetwork(path: string, { method = 'GET', query = {}, body, key }: Ask): Promise<any> {
  const given = Object.entries(query).filter((x): x is [string, string] => x[1] !== undefined);
  const file = body instanceof Blob;
  let answer: Response, content: any;
  try {
    answer = await fetch(`/api/${path}${given.length ? `?${new URLSearchParams(given)}` : ''}`, {
      method, cache: 'no-store', signal: AbortSignal.timeout(LONGEST_WAIT),
      ...(body === undefined ? {} : { headers: { 'content-type': file ? body.type : 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: file ? body : JSON.stringify(body) }),
    });
    // Anything but JSON, a photo or a PDF is not our server: the login page of a Wi-Fi network, for example.
    content = /^(image\/|application\/pdf)/.test(answer.headers.get('content-type') ?? '') ? await answer.blob() : await answer.json();
  } catch { throw problem(0); }
  if (answer.ok) return content;
  if (content?.code === 'no_login') onNoLogin();
  throw problem(answer.status, content ?? {});
}

let answerer: Answerer = overNetwork;
/** The demo answers from this browser instead of a server (lib/preview.ts). */
export const answerWith = (other: Answerer): void => { answerer = other; };
export const api = <T = any>(path: string, ask: Ask = {}): Promise<T> => answerer(path, ask);
