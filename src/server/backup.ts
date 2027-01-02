// Every record of a company, hidden ones too, for the owner's backup file (GET /api/backup).
import { asPerson } from './db';
import { notAllowed } from './errors';
import { TABLES as KINDS } from '@/lib/tables';

const OF_ORG = 'where org_id = $1', OF_MILLS = 'where mill_id in (select id from public.mills where org_id = $1)';
const OLDEST_FIRST = 'order by created_at, id';
/** These belong to the company; everything else belongs to one of its mills. */
const COMPANY = ['mills', 'memberships', 'permits', 'files'];
const TABLES: Record<string, string> = {
  ...Object.fromEntries(Object.keys(KINDS).map((t) => [t, `${COMPANY.includes(t) ? OF_ORG : OF_MILLS} ${OLDEST_FIRST}`])),
  organizations: 'where id = $1',
  tax_settings: OF_ORG,
};
const QUESTION = `select json_build_object(${Object.entries(TABLES)
  .map(([table, which]) => `'${table}', (select coalesce(json_agg(r), '[]') from (select * from public.${table} ${which}) r)`).join(',\n')})::text as json`;

export const backup = (userId: string, org: string): Promise<string> => asPerson(userId, async (db) => {
  const { rows: [{ owner }] } = await db.query<{ owner: boolean }>('select public.is_org_owner($1) as owner', [org]);
  if (!owner) throw notAllowed();
  return (await db.query<{ json: string }>(QUESTION, [org])).rows[0].json;
});
