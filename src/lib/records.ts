// Adding, changing and removing records on the server. New records made while working at the mill go through outbox.ts instead,
// which keeps them until there is signal.
import { api, problem } from './api';
import { TABLES, type Table } from './tables';
import type { Id, Reading } from './types';

export type { Table } from './tables';
type Row = Record<string, unknown>;

/** Saves a new record (or a list of them: all or none) and gives back what was saved. */
export const add = <T extends Row | Row[]>(table: Table, row: T): Promise<T extends Row[] ? any[] : any> => api(TABLES[table].route, { method: 'POST', body: row });
/** Changes a saved record. The tax details go by their company's id. */
export const change = (table: Table, id: Id, values: Row): Promise<any> =>
  api(TABLES[table].route, { method: 'PATCH', query: { [table === 'tax_settings' ? 'org' : 'id']: id }, body: values });
export const remove = (table: Table, id: Id): Promise<any> => api(TABLES[table].route, { method: 'DELETE', query: { id } });

/** Sends a document of a permit, or the photo of a report or quality sheet: `of` says which. */
export const sendFile = (id: Id, of: { org: Id; permit?: Id; notice?: Id; sheet?: Id; name: string }, file: Blob): Promise<any> => api(`files/${id}`, { method: 'PUT', query: of, body: file });
export const sendPhoto = (path: string, photo: Blob): Promise<any> => api(`photos/${path}`, { method: 'PUT', body: photo });

export async function loadFile(path: string): Promise<Blob> {
  const file = await api<Blob>(path);
  if (!(file instanceof Blob)) throw problem(0);
  return file;
}
const urls = new Map<string, Promise<string>>();
/** A photo or document (photos/<mill>/<purchase>.jpg or files/<id>) as a link the page can show; kept while the app is open. */
export function fileUrl(path: string): Promise<string> {
  const known = urls.get(path);
  if (known) return known;
  const loading = loadFile(path).then((file) => URL.createObjectURL(file));
  urls.set(path, loading);
  loading.catch(() => urls.delete(path));
  return loading;
}

// Scales and dryer sensors.
export const newDeviceKey = (id: Id): Promise<{ key: string }> => api(`devices/${id}/key`, { method: 'POST', body: {} });
/** What every scale of a mill shows right now. `empty` is only for the pretend scale of the demo: a truck without its load. */
export const scalesNow = (mill: Id, empty = false): Promise<Reading[]> => api('readings', { query: { mill, for: empty ? 'empty' : undefined } });
/** Everything one sensor sent since a moment. */
export const sensorSince = (mill: Id, device: Id, since: string): Promise<Reading[]> => api('readings', { query: { mill, device, since } });
