// The connection to Postgres, and doing something there as one signed-in person.
import { Pool, type PoolClient } from 'pg';
import { Refusal } from './errors';

/** Encrypted, and checked that it really is the database's own address. Only a database on this computer goes without. */
function address() {
  if (!process.env.DATABASE_URL) throw new Refusal(503, 'not_set_up', 'DATABASE_URL is missing: put the address of the database in .env');
  const url = new URL(process.env.DATABASE_URL);
  const plain = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) || url.searchParams.get('sslmode') === 'disable';
  if (!plain) url.searchParams.set('sslmode', 'verify-full');
  return url.href;
}

function makePool() {
  const pool = new Pool({ connectionString: address(), max: 10, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000, allowExitOnIdle: true });
  pool.on('error', (e) => console.error('A resting database connection was closed:', e.message)); // the next request opens a new one
  return pool;
}

// Kept on globalThis, so a reload while you work on the code does not open new connections every time.
const kept = globalThis as { gilingPool?: Pool };
/** The shared connections. Made when first needed, so the app can be built without a database. */
export const pool = (): Pool => (kept.gilingPool ??= makePool());

/**
 * Runs everything in one transaction as this person: the database's own rules then decide what they see and change.
 * All settings end with the transaction, so nothing of one person stays behind on a connection the next one gets.
 */
export async function asPerson<T>(userId: string, run: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool().connect();
  let broken: Error | undefined;
  try {
    await db.query('begin');
    await db.query(
      `select set_config('statement_timeout', '15s', true), set_config('idle_in_transaction_session_timeout', '30s', true),
              set_config('timezone', 'UTC', true), set_config('app.user_id', $1, true), set_config('role', 'app_user', true)`, [userId]);
    const result = await run(db);
    await db.query('commit');
    return result;
  } catch (error) {
    await db.query('rollback').catch((e: Error) => { broken = e; });
    throw error;
  } finally {
    db.release(broken); // a connection that cannot even undo is thrown away
  }
}

/** One question that answers with one ready-made piece of JSON, as this person. */
export const readJson = (userId: string, sql: string, values: unknown[]): Promise<string> =>
  asPerson(userId, async (db) => (await db.query<{ json: string }>(sql, values)).rows[0].json);
