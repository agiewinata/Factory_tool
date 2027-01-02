// Scales and dryer sensors. They have no login: a key that only they know says which one it is. What a number may be, how often it may
// come and whose it is, is decided in the database (db/22_scale_and_dryer.sql).
import { asPerson } from './db';
import { badRequest, failed, Refusal } from './errors';
import { checkId, idFrom, readJsonBody, type Ask } from './http';

const NOBODY = '';

/** POST /api/devices/<id>/key */
export const newKey = ({ params, person }: Ask): Promise<object> => asPerson(person.id, async (db) => {
  const { rows: [{ key }] } = await db.query<{ key: string }>('select public.new_device_key($1) as key', [checkId(params.id, 'id')]);
  return { key };
});

const number = (value: unknown, name: string): number | null => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw badRequest(`${name} is not a number`);
  return value;
};
/** POST /api/readings { kg, stable } or { temp_c, water_pct }, with the key as `Authorization: Bearer giling_...`. Nobody can guess one: it is 64 random letters and digits. */
export async function addReading(request: Request): Promise<Response> {
  try {
    const key = /^Bearer (giling_[0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!key) throw new Refusal(401, 'no_key', 'send the key of the device');
    const { kg, stable, temp_c, water_pct } = Object(await readJsonBody(request)) as Record<string, unknown>;
    const values = [number(kg, 'kg'), stable === true, number(temp_c, 'temp_c'), number(water_pct, 'water_pct')];
    const { rows: [answer] } = await asPerson(NOBODY, (db) => db.query<{ kept: boolean }>('select public.device_reading($1, $2, $3, $4, $5) as kept', [key, ...values]));
    return Response.json(answer, { headers: { 'cache-control': 'no-store' } });
  } catch (error) { return failed(error); }
}

/** GET /api/readings?mill=..: what each scale of a mill shows right now. With &device=..&since=<time>: everything one sensor sent, for its little chart. */
export function readings({ query, person }: Ask): Promise<object> {
  const mill = idFrom(query, 'mill'), device = query.has('device') ? idFrom(query, 'device') : null, since = query.get('since') ?? '';
  if (device && Number.isNaN(Date.parse(since))) throw badRequest('since is not right');
  return asPerson(person.id, async (db) => (device
    // At most some hundred points: one for each quarter of an hour is enough to see where it goes.
    ? await db.query(`select min(id::text)::uuid as id, device_id, max(at) as at, null as kg, null as stable, round(avg(temp_c), 1)::float8 as temp_c, round(avg(water_pct), 1)::float8 as water_pct
        from public.readings where mill_id = $1 and device_id = $2 and at >= greatest($3::timestamptz, now() - interval '5 days') group by device_id, date_bin('15 minutes', at, timestamptz '2020-01-01') order by at`, [mill, device, since])
    : await db.query(`select r.id, r.device_id, r.at, r.kg::float8 as kg, r.stable from public.devices d
        cross join lateral (select * from public.readings where device_id = d.id and not used order by at desc limit 1) r
        where d.mill_id = $1 and d.kind = 'scale' and d.deleted_at is null and r.at > now() - interval '15 seconds' order by d.created_at`, [mill])).rows);
}
