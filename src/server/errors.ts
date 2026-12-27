// What the browser hears when something goes wrong: a code it can translate, and never how the database is built.

/** A "no" of our own, with the status and code to answer. */
export class Refusal extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const badRequest = (message: string) => new Refusal(400, 'bad_request', message);
export const notAllowed = () => new Refusal(403, '42501', 'not allowed');

/** The Postgres codes a person can do something about, with plain words for the database's own (technical) messages. */
const KNOWN: [RegExp, number, string][] = [
  [/^42501$/, 403, 'permission denied'],
  [/^23505$/, 409, 'already there'],
  [/^23503$/, 409, 'linked record not found'],
  [/^(P0001|0A000|(22|23|54)\w{3})$/, 400, 'a value is not allowed'],
];
/** The database is away, starting, full or was busy with the same record: trying again later helps. */
const AWAY = /^(08|40|53|57)\w{3}$|^E[A-Z_]+$/;
const LOST = /timeout exceeded when trying to connect|connection terminated|client has encountered a connection error/i;

export const answerError = (status: number, body: { code: string; message: string; hint?: string }): Response =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Turns anything that was thrown into an answer. */
export function failed(thrown: unknown): Response {
  if (thrown instanceof Refusal) return answerError(thrown.status, { code: thrown.code, message: thrown.message });
  // Better Auth and connection pools wrap the real reason.
  const e = ((thrown as Error)?.cause ?? thrown) as Error & { code?: string; hint?: string; routine?: string };
  const code = String(e?.code ?? '');
  const known = KNOWN.find(([pattern]) => pattern.test(code));
  if (known) {
    // Messages our own rules raise are written for people; the built-in ones name tables and columns, so those stay here.
    const ours = e.routine === 'exec_stmt_raise';
    return answerError(known[1], { code, message: ours ? e.message : known[2], ...(ours && e.hint ? { hint: e.hint } : {}) });
  }
  console.error(thrown);
  if (AWAY.test(code) || LOST.test(e?.message ?? '')) return answerError(503, { code: 'no_database', message: 'the database cannot be reached right now' });
  return answerError(500, { code: 'server', message: 'something went wrong on the server' });
}
