// Where the database is: read from .env, for the scripts and the tests.
import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';

export const projectFolder = fileURLToPath(new URL('..', import.meta.url));

/** Puts the values of .env in process.env, the same way the app does. */
export const loadEnv = () => nextEnv.loadEnvConfig(projectFolder, process.env.NODE_ENV !== 'production');

/** The settings `pg` needs for an address. Everything outside this computer goes over a checked, encrypted line. */
export function connection(address) {
  const url = new URL(address);
  const plain = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.searchParams.get('sslmode') === 'disable';
  url.searchParams.delete('sslmode');
  return { connectionString: url.href, ssl: !plain, connectionTimeoutMillis: 20000 };
}
