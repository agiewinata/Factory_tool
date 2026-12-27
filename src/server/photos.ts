// Photos of the scale: sent before their purchase, and never changed or removed afterwards.
// The row in scale_photos decides who may add or see one; the picture is in that row or in object storage.
import { asPerson } from './db';
import { badRequest, Refusal } from './errors';
import { readBody, type Ask } from './http';
import { hasStore, loadPhoto, savePhoto } from './photo-store';

const MAX = 400_000;
const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const PATH = new RegExp(`^${ID}/${ID}\\.jpg$`);

/** "<mill id>/<purchase id>.jpg", and nothing else. */
function pathOf({ mill, file }: Record<string, string>): string {
  const path = `${mill}/${file}`;
  if (!PATH.test(path)) throw badRequest('no such photo name');
  return path;
}

/** Saves a photo. When there already is one with this name, that one stays. */
export async function putPhoto({ request, params, person }: Ask): Promise<object> {
  const path = pathOf(params);
  const photo = await readBody(request, 'image/jpeg', MAX);
  if (photo.length < 4 || photo.readUIntBE(0, 3) !== 0xffd8ff) throw badRequest('this is not a JPEG photo');
  await asPerson(person.id, async (db) => {
    const { rowCount } = await db.query('insert into public.scale_photos (path, data) values ($1, $2) on conflict do nothing', [path, hasStore ? null : photo]);
    // Still inside the transaction: if the storage fails, the row goes too and the phone tries again.
    if (rowCount && hasStore) await savePhoto(path, new Uint8Array(photo));
  });
  return { path };
}

export async function getPhoto({ params, person }: Ask): Promise<Response> {
  const path = pathOf(params);
  const found = await asPerson(person.id, async (db) => (await db.query<{ data: Buffer | null }>('select data from public.scale_photos where path = $1', [path])).rows[0]);
  if (!found) throw new Refusal(404, 'not_found', 'no such photo');
  return new Response(found.data ? new Uint8Array(found.data) : await loadPhoto(path), { headers: { 'content-type': 'image/jpeg' } });
}
