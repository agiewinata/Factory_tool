// Starting a company with its first mill (POST /api/company). Who may start one is decided by create_org() in the database.
import { asPerson } from './db';
import { badRequest } from './errors';
import { readJsonBody, type Ask } from './http';

export async function startCompany({ request, person }: Ask): Promise<object> {
  const { name, mill, capacity, ...other } = Object(await readJsonBody(request)) as Record<string, unknown>;
  if (typeof name !== 'string' || typeof mill !== 'string' || typeof capacity !== 'number' || Object.keys(other).length) throw badRequest('send { name, mill, capacity }');
  return asPerson(person.id, async (db) => {
    const { rows } = await db.query<{ id: string }>('select public.create_org($1, $2, $3) as id', [name, mill, capacity]);
    return { id: rows[0].id };
  });
}
