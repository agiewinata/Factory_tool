// Documents of a permit (a scan or PDF), and the photo of a report or a quality sheet. The row in `files` decides who may add or see one;
// the file itself is in `file_data`, or in object storage when that is set up.
import { asPerson } from './db';
import { badRequest, notAllowed, Refusal } from './errors';
import { checkId, idFrom, readBody, typeOf, type Ask } from './http';
import { hasStore, load, save } from './photo-store';

const MAX = 4_000_000; // most hosts stop at 4.5 MB
/** How a file of each kind starts: a web page or program with another name is refused. */
const STARTS: Record<string, string> = { 'application/pdf': '255044462d', 'image/jpeg': 'ffd8ff', 'image/png': '89504e470d0a1a0a' };
const placeOf = (id: string) => `files/${id}`;

/** PUT /api/files/<id>?org=..&permit=.. (or &notice=.. or &sheet=..)&name=..: saves the file. One that is already there stays as it is. */
export async function putFile({ request, params, query, person }: Ask): Promise<object> {
  const id = checkId(params.id, 'id'), org = idFrom(query, 'org');
  const [permit, notice, sheet] = ['permit', 'notice', 'sheet'].map((name) => (query.has(name) ? idFrom(query, name) : null));
  const file = await readBody(request, Object.keys(STARTS), MAX), type = typeOf(request);
  if (!file.length || !file.toString('hex', 0, 8).startsWith(STARTS[type])) throw badRequest('this is not a PDF or photo');
  return asPerson(person.id, async (db) => {
    const { rows: [added] } = await db.query(
      `insert into public.files as f (id, org_id, permit_id, notice_id, sheet_id, name, type, size) values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do nothing returning row_to_json(f) as row`, [id, org, permit, notice, sheet, query.get('name') || 'Dokumen', type, file.length]);
    if (!added) {
      const { rows: [had] } = await db.query('select row_to_json(f) as row from public.files f where id = $1', [id]);
      if (!had) throw notAllowed();
      return had.row;
    }
    // Still inside the transaction: if the storage fails, the row goes too and the phone tries again.
    await (hasStore ? save(placeOf(id), new Uint8Array(file), type) : db.query('insert into public.file_data (id, data) values ($1, $2)', [id, file]));
    return added.row;
  });
}

export async function getFile({ params, person }: Ask): Promise<Response> {
  const id = checkId(params.id, 'id');
  const found = await asPerson(person.id, async (db) => (await db.query<{ type: string; data: Buffer | null }>(
    'select f.type, d.data from public.files f left join public.file_data d on d.id = f.id where f.id = $1 and f.deleted_at is null', [id])).rows[0]);
  if (!found) throw new Refusal(404, 'not_found', 'no such file');
  // It is only ever downloaded or shown as a picture by the app itself, never opened as a page of this site.
  return new Response(found.data ? new Uint8Array(found.data) : await load(placeOf(id)), { headers: { 'content-type': found.type, 'content-disposition': 'attachment' } });
}
