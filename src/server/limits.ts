// How often something may be tried. Counted in the database, so it holds however many servers run.
import { pool } from './db';

/** Always on in production. While you work on the app, RATE_LIMITS=off in .env turns it off. */
export const limitsOn = process.env.NODE_ENV === 'production' || process.env.RATE_LIMITS !== 'off';

/** Counts one more try for this key; true when there were more than `max` within the window. */
export async function tooMany(key: string, max: number, seconds: number): Promise<boolean> {
  if (!limitsOn) return false;
  const { rows } = await pool().query<{ count: number }>(
    `insert into auth.rate_limits as r (key, count, last_request) values ($1, 1, $2::bigint)
     on conflict (key) do update set
       count = case when r.last_request < $2::bigint - $3::bigint then 1 else r.count + 1 end,
       last_request = case when r.last_request < $2::bigint - $3::bigint then $2::bigint else r.last_request end
     returning count`, [key, Date.now(), seconds * 1000]);
  return rows[0].count > max;
}
