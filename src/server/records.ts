// Adding and changing records, the same way for every feature. A route only says which table and which columns may be sent;
// who may do it, and whether the numbers make sense, is decided by the database's own rules.
import type { PoolClient } from 'pg';
import { asPerson } from './db';
import { badRequest, notAllowed, Refusal } from './errors';
import { idFrom, readJsonBody, route } from './http';

type Values = Record<string, string | number | boolean | null>;
interface Columns {
  /** Columns a new record may have (its id may always be sent). */
  add?: readonly string[];
  /** Columns that may be changed later. */
  change?: readonly string[];
  /** Which record: ?id= in the address, unless the table goes by another column. */
  key?: { column: string; query: string };
  /** A column that gets the time of the change. */
  stamp?: string;
}
const MAX_ROWS = 500;

/** Lets only the listed columns through, holding plain values. */
function pick(sent: unknown, columns: readonly string[]): Values {
  if (typeof sent !== 'object' || sent === null || Array.isArray(sent)) throw badRequest('send one record');
  const names = Object.keys(sent);
  const unknown = names.find((name) => !columns.includes(name));
  if (unknown !== undefined) throw badRequest(`this cannot be sent: ${unknown.slice(0, 40)}`);
  if (!names.length) throw badRequest('nothing was sent');
  if (Object.values(sent).some((v) => typeof v === 'object' && v !== null)) throw badRequest('only plain values');
  return sent as Values;
}

/**
 * Saves one new record. Sending the same id again changes nothing and gives the saved record back, so a phone that lost
 * its signal halfway can simply try again. (Column names come from the route's own list, values always go in as parameters.)
 */
async function addOne(db: PoolClient, table: string, row: Values): Promise<unknown> {
  const names = Object.keys(row);
  const id = row.id === undefined ? '' : ` where not exists (select 1 from public.${table} where id = $${names.indexOf('id') + 1})`;
  const { rows } = await db.query(
    `insert into public.${table} as t (${names.join(', ')}) select ${names.map((_, i) => `$${i + 1}`).join(', ')}${id} on conflict (id) do nothing returning row_to_json(t) as row`,
    Object.values(row));
  if (rows.length) return rows[0].row;
  const saved = await db.query(`select row_to_json(t) as row from public.${table} t where id = $1`, [row.id]);
  if (!saved.rows.length) throw new Refusal(409, '23505', 'already there');
  return saved.rows[0].row;
}

/** The POST, PATCH and DELETE of one table. */
export function records(table: string, { add = [], change = [], key = { column: 'id', query: 'id' }, stamp }: Columns) {
  const sendable = ['id', ...add];
  return {
    /** Body: one record, or a list of them (all saved, or none). Answers with what was saved. */
    POST: route(async ({ request, person }) => {
      const sent = await readJsonBody(request);
      const list = Array.isArray(sent) ? sent : [sent];
      if (!list.length || list.length > MAX_ROWS) throw badRequest(`send 1 to ${MAX_ROWS} records`);
      const rows = list.map((row) => pick(row, sendable));
      const saved = await asPerson(person.id, async (db) => {
        const done: unknown[] = [];
        for (const row of rows) done.push(await addOne(db, table, row));
        return done;
      });
      return Array.isArray(sent) ? saved : saved[0] as object;
    }),

    /** Body: the columns to change. Answers with the changed record. */
    PATCH: route(async ({ request, query, person }) => {
      const id = idFrom(query, key.query);
      const values = pick(await readJsonBody(request), change);
      const set = [...Object.keys(values).map((name, i) => `${name} = $${i + 2}`), ...(stamp ? [`${stamp} = now()`] : [])];
      return asPerson(person.id, async (db) => {
        const { rows } = await db.query(`update public.${table} as t set ${set.join(', ')} where ${key.column} = $1 returning row_to_json(t) as row`, [id, ...Object.values(values)]);
        if (!rows.length) throw notAllowed();
        return rows[0].row;
      });
    }),

    /** Removes for good. Only the team list uses this; records are hidden with deleted_at instead. */
    DELETE: route(async ({ query, person }) => {
      const id = idFrom(query, key.query);
      return asPerson(person.id, async (db) => {
        const { rowCount } = await db.query(`delete from public.${table} where ${key.column} = $1`, [id]);
        if (!rowCount) throw notAllowed();
        return { id };
      });
    }),
  };
}
