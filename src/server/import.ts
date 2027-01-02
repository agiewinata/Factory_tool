// Saving what the app read from an Excel file with old records. All rows are saved in one step, or none. Who may do it, and whether
// every row belongs to this mill, is decided by the database's own rules (db/24_import.sql).
import type { PoolClient } from 'pg';
import { asPerson } from './db';
import { badRequest } from './errors';
import { checkId, readJsonBody, type Ask } from './http';

const MB = 1_000_000;
type Row = Record<string, unknown>;
/** What a file may hold: the table it goes to, the columns that may be sent, and how many rows. */
const PARTS = {
  farmers: { table: 'farmers', columns: ['id', 'name', 'village', 'phone'], most: 1000 },
  buyers: { table: 'buyers', columns: ['id', 'name', 'kind', 'phone', 'limit_rp', 'pay_days'], most: 500 },
  advances: { table: 'advances', columns: ['id', 'farmer_id', 'amount_rp', 'note'], most: 450 },
  debts: { table: 'debts', columns: ['id', 'buyer_id', 'farmer_id', 'amount_rp', 'since_on', 'note'], most: 500 },
  stock: { table: 'stock_adjustments', columns: ['id', 'item', 'kg', 'note'], most: 5 },
} as const;
type Part = keyof typeof PARTS;

function rowsOf(sent: Row, part: Part): Row[] {
  const { columns, most } = PARTS[part], rows = sent[part] ?? [];
  if (!Array.isArray(rows) || rows.length > most) throw badRequest(`at most ${most} rows of ${part}`);
  for (const row of rows) {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) throw badRequest('send rows');
    const wrong = Object.entries(row).find(([name, value]) => !(columns as readonly string[]).includes(name) || (typeof value === 'object' && value !== null));
    if (wrong) throw badRequest(`this cannot be sent: ${wrong[0].slice(0, 40)}`);
  }
  return rows;
}
/** All rows of a table in one question: what is the same for each of them goes in `all`. */
async function save(db: PoolClient, part: Part, rows: Row[], all: Row) {
  if (!rows.length) return;
  const { table, columns } = PARTS[part], names = [...new Set([...columns.filter((c) => rows.some((r) => r[c] !== undefined)), ...Object.keys(all)])].join(', ');
  await db.query(`insert into public.${table} (${names}) select ${names} from jsonb_populate_recordset(null::public.${table}, $1)`, [JSON.stringify(rows.map((row) => ({ ...row, ...all })))]);
}

/** POST /api/import { id, mill_id, name, farmers: [..], buyers: [..], advances: [..], debts: [..], stock: [..] } */
export async function importRows({ request, person }: Ask): Promise<object> {
  const sent = Object(await readJsonBody(request, MB)) as Row, { id, mill_id, name } = sent;
  const known = ['id', 'mill_id', 'name', ...Object.keys(PARTS)], other = Object.keys(sent).find((key) => !known.includes(key));
  if (other) throw badRequest(`this cannot be sent: ${other.slice(0, 40)}`);
  const import_id = checkId(String(id), 'id'), mill = checkId(String(mill_id), 'mill_id'), here = { mill_id: mill, import_id };
  if (typeof name !== 'string') throw badRequest('name must be text');
  const rows = Object.fromEntries((Object.keys(PARTS) as Part[]).map((part) => [part, rowsOf(sent, part)])) as Record<Part, Row[]>;
  const counts = { farmers: rows.farmers.length, buyers: rows.buyers.length, debts: rows.advances.length + rows.debts.length, stock: rows.stock.length };
  if (!Object.values(counts).some(Boolean)) throw badRequest('nothing was sent');
  return asPerson(person.id, async (db) => {
    const { rows: [saved] } = await db.query(`insert into public.imports as i (id, mill_id, name, counts) values ($1, $2, $3, $4) on conflict (id) do nothing returning row_to_json(i) as row`, [import_id, mill, name, JSON.stringify(counts)]);
    if (!saved) { // sent twice: the first time it was saved
      const { rows: [had] } = await db.query('select row_to_json(i) as row from public.imports i where id = $1', [import_id]);
      if (had) return had.row;
      throw badRequest('this id is taken');
    }
    await save(db, 'farmers', rows.farmers, here);
    await save(db, 'buyers', rows.buyers, here);
    // No cash changed hands today: it was lent before the app.
    await save(db, 'advances', rows.advances, { ...here, kind: 'give', how: 'transfer' });
    await save(db, 'debts', rows.debts, here);
    await save(db, 'stock', rows.stock, here);
    return saved.row;
  });
}
