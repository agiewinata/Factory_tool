// Adding, changing and removing records on the server. New records made while working at the mill go through outbox.ts instead,
// which keeps them until there is signal.
import { api, problem } from './api';
import type { Id } from './types';

/** The address of each kind of record: a paddy purchase goes to /api/purchases. */
export const ROUTES = {
  gate_visits: 'gate', paddy_purchases: 'purchases', milling_runs: 'milling', sales: 'sales', stock_adjustments: 'stock',
  farmers: 'farmers', buyers: 'buyers', expenses: 'expenses', advances: 'advances', orders: 'orders', cash_counts: 'cash', permits: 'permits',
  mills: 'mills', machines: 'machines', memberships: 'team', tax_settings: 'tax', organizations: 'company',
} as const;
export type Table = keyof typeof ROUTES;
type Row = Record<string, unknown>;

/** Saves a new record (or a list of them: all or none) and gives back what was saved. */
export const add = <T extends Row | Row[]>(table: Table, row: T): Promise<T extends Row[] ? any[] : any> => api(ROUTES[table], { method: 'POST', body: row });
/** Changes a saved record. The tax details go by their company's id. */
export const change = (table: Table, id: Id, values: Row): Promise<any> =>
  api(ROUTES[table], { method: 'PATCH', query: { [table === 'tax_settings' ? 'org' : 'id']: id }, body: values });
export const remove = (table: Table, id: Id): Promise<any> => api(ROUTES[table], { method: 'DELETE', query: { id } });

export const sendPhoto = (path: string, photo: Blob): Promise<any> => api(`photos/${path}`, { method: 'PUT', body: photo });

export async function loadPhoto(path: string): Promise<Blob> {
  const photo = await api<Blob>(`photos/${path}`);
  if (!(photo instanceof Blob)) throw problem(0);
  return photo;
}
const photos = new Map<string, Promise<string>>();
/** A scale photo as a link the page can show; kept while the app is open. */
export function photoUrl(path: string): Promise<string> {
  const known = photos.get(path);
  if (known) return known;
  const loading = loadPhoto(path).then((photo) => URL.createObjectURL(photo));
  photos.set(path, loading);
  loading.catch(() => photos.delete(path));
  return loading;
}
