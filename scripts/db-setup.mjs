// `npm run db:setup`: gets the database in DATABASE_URL (.env) ready, by running every file in db/ that did not run there yet.
// Safe to run again. Each file runs completely or not at all.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { connection, loadEnv, projectFolder } from './db-connect.mjs';

// What went wrong, in plain words. Never the address itself, because the password is in it.
const REASONS = {
  ERR_INVALID_URL: 'DATABASE_URL in .env is not a database address. It must start with postgresql://',
  '28P01': 'The database did not accept the name or password in DATABASE_URL. Copy the connection string from Neon again.',
  '3D000': 'The database named at the end of DATABASE_URL does not exist.',
  ENOTFOUND: 'No database was found at the address in DATABASE_URL. Check it, and your internet.',
  ECONNREFUSED: 'Nothing answers at the address in DATABASE_URL. Is the database running?',
};

/** The key that signs logins. Made once, kept in .env, never shown. */
function addSecret() {
  if (process.env.BETTER_AUTH_SECRET) return;
  const file = join(projectFolder, '.env');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const line = `BETTER_AUTH_SECRET=${randomBytes(32).toString('base64url')}`;
  const empty = /^BETTER_AUTH_SECRET=[ \t]*(""|'')?[ \t]*(?=\r?$)/m;
  const added = `${text}${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`;
  writeFileSync(file, empty.test(text) ? text.replace(empty, line) : added, { mode: 0o600 });
  console.log('Added BETTER_AUTH_SECRET to .env: a random key that keeps logins safe.');
}

/** Runs `work` completely or not at all, and lets only one setup run at a time. */
async function together(db, work) {
  await db.query('begin');
  try {
    await db.query(`select pg_advisory_xact_lock(hashtext('giling db:setup'))`);
    const result = await work();
    await db.query('commit');
    return result;
  } catch (e) {
    await db.query('rollback').catch(() => {});
    throw e;
  }
}

async function applyFile(db, name) {
  const sql = readFileSync(join(projectFolder, 'db', name), 'utf8').replace(/\r\n/g, '\n');
  const isNew = await together(db, async () => {
    if ((await db.query('select from public.db_files where name = $1', [name])).rowCount) return false;
    await db.query(sql).catch((e) => {
      const where = e.position ? `, line ${sql.slice(0, e.position).split('\n').length}` : '';
      throw Object.assign(new Error(`${name}${where}: ${e.message}. Nothing of this file was kept.`), { fromFile: true });
    });
    await db.query('insert into public.db_files (name) values ($1)', [name]);
    return true;
  });
  console.log(`  ${name}  ${isNew ? 'done' : 'was already done'}`);
  return isNew;
}

async function setup() {
  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error('There is no database address yet. In Neon, press "Connect" and copy the connection string, then put it in the file .env as\n  DATABASE_URL=<what you copied>\nand run `npm run db:setup` again.');
    process.exitCode = 1;
    return;
  }
  const db = new pg.Client(connection(process.env.DATABASE_URL));
  try {
    await db.connect();
    console.log('Connected to the database.');
    await together(db, () => db.query('create table if not exists public.db_files (name text primary key, applied_at timestamptz not null default now())'));
    let added = 0;
    for (const name of readdirSync(join(projectFolder, 'db')).filter((f) => f.endsWith('.sql')).sort()) added += await applyFile(db, name);
    console.log(added ? `The database is ready: ${added} files were new.` : 'The database was already up to date.');
  } finally {
    await db.end().catch(() => {});
  }
  addSecret();
}

setup().catch((e) => {
  console.error(e.fromFile ? e.message : REASONS[e.code] ?? `The database could not be set up (${e.code ?? 'no answer in time'}).`);
  process.exitCode = 1;
});
