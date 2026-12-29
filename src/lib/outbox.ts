// New records wait here, on the phone, until they are sent. So the gate clerk can keep working with no signal.
import * as records from './records';
import { saved } from './storage';
import { isRetryable, uuid } from './sync';
import type { Id, OrgData, OutboxItem } from './types';

type Row = Record<string, any>;
export interface Sent { sent: number; failed: { item: OutboxItem; error: any }[]; offline: boolean }

const KEY = 'giling:outbox';
// Records belong to the person who typed them; on a shared phone each person only sends their own.
let me = '';
export const setUser = (email: string): void => { me = email; };
const everyones = () => saved.get<OutboxItem[]>(KEY, []);
const keep = (items: OutboxItem[]) => saved.set(KEY, items);
export const outbox = (): OutboxItem[] => everyones().filter((x) => x.user === me);

/**
 * Saves a new record on the phone, with an id made here; flush() sends it. Sending the same id twice saves it once.
 * `local` holds extra fields only for showing it before the server has it.
 */
export function queue(orgId: Id, table: records.Table, row: Row, local: Row = {}, extra: Partial<OutboxItem> = {}): Id {
  const item: OutboxItem = { user: me, orgId, table, row: { id: uuid(), ...row }, local: { created_at: new Date().toISOString(), ...local }, ...extra };
  keep([...everyones(), item]);
  return item.row.id;
}

/** A photo as text (a data: link), the way it is kept here. */
export const photoText = (photo: Blob) => new Promise<string>((done, failed) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result));
  r.onerror = failed;
  r.readAsDataURL(photo);
});
/** And back into a file. */
export function photoFile(url: string): Blob {
  const bytes = Uint8Array.from(atob(url.split(',')[1] || ''), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: url.slice(5, url.indexOf(';')) });
}

/** These keep the time they were written, also when they are sent much later. The others go by a date of their own, or by the server's clock. */
const TIMED: records.Table[] = ['gate_visits', 'paddy_purchases', 'milling_runs', 'sales', 'orders', 'stock_adjustments', 'notices'];
/** How long a record waited here, in seconds. Not when it was written, because the clock of a phone can be wrong. */
const waited = ({ table, local }: OutboxItem) => (TIMED.includes(table) ? { age_s: Math.max(0, Math.round((Date.now() - Date.parse(local.created_at)) / 1000)) } : {});

/** Sends one record. A scale photo goes first: the purchase is only accepted once its photo is there. The photo of a report goes last: it hangs on the report. */
async function sendOne(item: OutboxItem) {
  if (item.photo?.data) {
    await records.sendPhoto(item.photo.path, photoFile(item.photo.data));
    keep(everyones().map((x) => (x.row.id === item.row.id ? { ...x, photo: { path: item.photo!.path } } : x)));
  }
  await records.add(item.table, { ...item.row, ...waited(item) });
  if (item.file) await records.sendFile(item.file.id, { org: item.orgId, [item.table === 'permits' ? 'permit' : 'notice']: item.row.id, name: item.file.name }, photoFile(item.file.data));
}

async function sendAll(): Promise<Sent> {
  const result: Sent = { sent: 0, failed: [], offline: false };
  for (let item = outbox()[0]; item; item = outbox()[0]) {
    const error = await sendOne(item).then(() => null, (e) => e);
    if (error && isRetryable(error)) return { ...result, offline: true };
    // Sent, or refused for good (not allowed, a bad number): either way it leaves the phone.
    keep(everyones().filter((x) => x.row.id !== item.row.id));
    if (error) result.failed.push({ item, error });
    else result.sent++;
  }
  return result;
}
let sending: Promise<Sent> | null = null;
/** Sends what is waiting, oldest first. */
export const flush = (): Promise<Sent> => (sending ??= sendAll().finally(() => { sending = null; }));

/** Which list on screen a waiting record belongs to. */
const LISTS: Partial<Record<records.Table, keyof OrgData>> = {
  gate_visits: 'gate', paddy_purchases: 'buys', milling_runs: 'runs', sales: 'sales', farmers: 'farmers', buyers: 'buyers', stock_adjustments: 'adj',
  expenses: 'expenses', advances: 'advances', orders: 'orders', cash_counts: 'cash', permits: 'permits', notices: 'notices',
};
/** The server's records plus the ones that still wait here, marked _pending. */
export function withPending<T extends OrgData | null>(data: T, orgId: Id): T {
  if (!data) return data;
  const all: Row = { ...data };
  for (const { table, row, local, photo, file, ...item } of outbox()) {
    const list = LISTS[table];
    if (item.orgId !== orgId || !list || all[list]?.some((r: Row) => r.id === row.id)) continue;
    all[list] = [...(all[list] || []), { ...row, ...local, _pending: true, ...(photo?.data || file ? { _photo: photo?.data ?? file?.data } : {}) }];
  }
  return all as T;
}
