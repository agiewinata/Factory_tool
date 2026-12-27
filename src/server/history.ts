// One month of one list, however long ago (GET /api/history). The browser keeps the last 90 days by itself.
import { badRequest } from './errors';
import { readJson } from './db';
import { MILLS, MONTH } from './sync-parts';

const isList = (name: string | null): name is keyof typeof MONTH => name !== null && Object.hasOwn(MONTH, name);

export function history(userId: string, org: string, query: URLSearchParams): Promise<string> {
  const name = query.get('list'), month = query.get('month') ?? '';
  if (!isList(name)) throw badRequest('list is not right');
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw badRequest('month is not right');
  return readJson(userId, `with ${MILLS} select ${MONTH[name]}::text as json`, [org, `${month}-01`]);
}
