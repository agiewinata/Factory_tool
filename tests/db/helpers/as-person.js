// Talks to the database the way the API does: every call in its own transaction, as the role app_user, for one person.
// So these tests attack the database rules as someone who already got past the API.
// person.from('sales').select().eq('id', x).single() and person.rpc('name', { ... }) answer { data, error }.
import pg from 'pg';
import { connection, loadEnv } from '../../../scripts/db-connect.mjs';

loadEnv();
const address = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!address) throw new Error('Put DATABASE_URL (or TEST_DATABASE_URL) in .env and run `npm run db:setup` first.');
const pool = new pg.Pool({ ...connection(address), max: 20 });

const OWNER = Symbol('the database owner'); // skips the row rules, like the SQL editor
const name = pg.escapeIdentifier;
// Typing mistakes in a test (unknown column, table, function, bad SQL) must stop it, not look like a refused attack.
const MISTAKES = new Set(['42601', '42703', '42P01', '42883', '42P02', '42P18', '42804']);

const become = (db, id) => db.query(`select set_config('role', 'app_user', true), set_config('app.user_id', $1, true)`, [id]);

/** One transaction as this person. It is undone when something is refused, or always with keep = false. */
export async function once(who, work, keep = true) {
  const db = await pool.connect();
  try {
    await db.query('begin');
    if (who !== OWNER) await become(db, who);
    const data = await work(db);
    await db.query(keep ? 'commit' : 'rollback');
    return { data, error: null };
  } catch (e) {
    await db.query('rollback');
    if (!(e instanceof pg.DatabaseError || e.code === 'not_one') || MISTAKES.has(e.code)) throw e;
    return { data: null, error: { code: e.code, message: e.message, hint: e.hint ?? null } };
  } finally { db.release(); }
}

const TESTS = { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like' };

/** One question to one table, built step by step and sent when it is awaited. */
class Query {
  constructor(who, table) { Object.assign(this, { who, table: `public.${name(table)}`, verb: 'select', values: [], where: [], tail: '' }); }

  value(v) { return `$${this.values.push(v)}`; }
  select(columns = '*') { this.returning = columns === '*' ? 't.*' : columns.split(',').map((c) => `t.${name(c.trim())}`).join(', '); return this; }
  insert(rows, extra = '') {
    const list = [rows].flat(), columns = Object.keys(list[0]).map(name).join(', ');
    return this.change(`insert into ${this.table} as t (${columns}) select ${columns} from jsonb_populate_recordset(null::${this.table}, ${this.value(JSON.stringify(list))}) ${extra}`);
  }
  /** Sending the same record twice saves it once. */
  upsert(rows) { return this.insert(rows, 'on conflict (id) do nothing'); }
  update(changes) {
    const set = Object.keys(changes).map((c) => `${name(c)} = v.${name(c)}`).join(', ');
    return this.change(`update ${this.table} as t set ${set} from jsonb_populate_record(null::${this.table}, ${this.value(JSON.stringify(changes))}) as v`);
  }
  delete() { return this.change(`delete from ${this.table} as t`); }
  change(sql) { this.verb = 'change'; this.sql = sql; return this; }

  in(column, list) { this.where.push(`t.${name(column)} = any (${this.value(list)})`); return this; }
  isNull(column) { this.where.push(`t.${name(column)} is null`); return this; }
  order(column) { this.tail += ` order by t.${name(column)}`; return this; }
  limit(n) { this.tail += ` limit ${Number(n)}`; return this; }
  single() { this.one = true; return this; }
  maybeSingle() { this.one = 'or none'; return this; }

  async run(db) {
    const where = this.where.length ? ` where ${this.where.join(' and ')}` : '';
    const sql = this.verb === 'select' ? `select ${this.returning} from ${this.table} as t${where}${this.tail}` : `${this.sql}${where}${this.returning ? ` returning ${this.returning}` : ''}`;
    if (!this.returning) { await db.query(sql, this.values); return null; }
    // Rows come back as JSON made by Postgres, like the API sends them.
    const rows = (await db.query(`with r as (${sql}) select coalesce(json_agg(r), '[]') as rows from r`, this.values)).rows[0].rows;
    if (!this.one) return rows;
    if (rows.length > 1 || (!rows.length && this.one !== 'or none')) throw Object.assign(new Error(`expected one row, got ${rows.length}`), { code: 'not_one' });
    return rows[0] ?? null;
  }
  then(done, failed) { return once(this.who, (db) => this.run(db)).then(done, failed); }
}
for (const [word, sign] of Object.entries(TESTS)) Query.prototype[word] = function (column, v) { this.where.push(`t.${name(column)} ${sign} ${this.value(v)}`); return this; };

const callFunction = async (db, fn, args = {}) => {
  const list = Object.keys(args).map((k, i) => `${name(k)} => $${i + 1}`).join(', ');
  return (await db.query(`select public.${name(fn)}(${list}) as answer`, Object.values(args))).rows[0]?.answer ?? null;
};

const client = (who) => ({
  from: (table) => new Query(who, table),
  rpc: (fn, args) => once(who, (db) => callFunction(db, fn, args)),
  sql: (text, values) => once(who, async (db) => (await db.query(text, values)).rows),
  /** Tries any SQL and always undoes it, so an attack that works by accident leaves nothing behind. */
  attempt: (text, values) => once(who, async (db) => (await db.query(text, values)).rows, false),
});

export const admin = client(OWNER);
/** Someone with this id, or with no id at all: ''. */
export const as = (id) => ({ id, ...client(id) });

/** Makes a login, as if this person signed up (and clicked the link in the email). */
export async function newPerson(email, confirmed = true) {
  const { data, error } = await admin.sql('insert into auth.users (email, email_verified) values ($1, $2) returning id', [email, confirmed]);
  if (error) throw new Error(error.message);
  return { email, ...as(data[0].id) };
}

/**
 * Starts a company while "anyone may start one" is on (or off). The switch is put back in the same
 * transaction, so the other tests never notice.
 */
export const startCompany = (person, args, anyone = true) => once(OWNER, async (db) => {
  const flip = (on) => db.query('update public.app_settings set anyone_can_create_company = $1 where id', [on]);
  const before = (await db.query('select anyone_can_create_company as on from public.app_settings where id for update')).rows[0].on;
  await flip(anyone);
  await become(db, person.id);
  const id = await callFunction(db, 'create_org', args);
  await db.query(`select set_config('role', 'none', true)`);
  await flip(before);
  return id;
});

/** Removes everyone whose email ends like this, their companies and the history of those, then hangs up. */
export async function cleanUp(emailEnd) {
  const { error } = await once(OWNER, async (db) => {
    const mine = `(select org_id from public.memberships where role = 'owner' and email like '%' || $1)`;
    const orgs = (await db.query(`select array_agg(org_id) as ids from ${mine} o`, [emailEnd])).rows[0].ids ?? [];
    await db.query('delete from public.scale_photos where public.scale_mill(path) in (select id from public.mills where org_id = any ($1))', [orgs]);
    await db.query('delete from public.organizations where id = any ($1)', [orgs]);
    // A mill removed during a test left history without a company; the row about its start still names the company.
    await db.query(`delete from public.audit_log a using public.audit_log m
      where a.org_id is null and m.table_name = 'mills' and m.org_id = any ($1) and coalesce(a.after, a.before) ->> 'mill_id' = m.row_id::text`, [orgs]);
    await db.query('delete from public.audit_log where org_id = any ($1) or (org_id is null and at = now())', [orgs]);
    await db.query(`delete from auth.users where email like '%' || $1`, [emailEnd]);
  });
  await pool.end();
  if (error) throw new Error(error.message);
}
