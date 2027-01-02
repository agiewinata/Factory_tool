// Old records from one Excel file: what each column means, what is wrong with a row, and what is new. Nothing is saved here: the
// page shows the outcome first, and the server and the database check every row again.
import type { Words } from './i18n';
import type { Id, Item, OrgData } from './types';
import { uuid } from './sync';
import type { Cell, ReadSheet } from './xlsx-read';

export type ImportPart = 'farmers' | 'buyers' | 'debts' | 'stock';
export const IMPORT_PARTS: ImportPart[] = ['farmers', 'buyers', 'debts', 'stock'];
type Row = Record<string, string | number | null>;
/** What goes to the server: see server/import.ts. */
export interface ImportRows { farmers: Row[]; buyers: Row[]; advances: Row[]; debts: Row[]; stock: Row[] }
export interface Problem { part: ImportPart; /** As Excel numbers it; 0: the sheet itself. */ row: number; text: string }
export interface Checked { rows: ImportRows; fresh: Record<ImportPart, number>; known: Record<ImportPart, number>; problems: Problem[]; sheets: number }

const MOST: Record<ImportPart, number> = { farmers: 1000, buyers: 500, debts: 450, stock: 5 };
/** The names of the sheets and columns that are understood, in both languages and in the words people use. */
const SHEETS: Record<ImportPart, string[]> = { farmers: ['petani', 'farmers', 'farmer'], buyers: ['pembeli', 'buyers', 'buyer', 'pelanggan'], debts: ['utang', 'hutang', 'debts', 'debt', 'piutang'], stock: ['stok', 'stock'] };
const COLUMNS: Record<string, string[]> = {
  name: ['nama', 'nama petani', 'nama pembeli', 'name', 'farmer name', 'buyer name'], village: ['desa', 'village', 'alamat'], phone: ['no hp', 'hp', 'telepon', 'no telepon', 'phone', 'wa'],
  limit_rp: ['batas utang', 'batas', 'limit'], pay_days: ['jatuh tempo', 'tempo', 'days to pay'], who: ['siapa', 'who', 'jenis'], amount_rp: ['jumlah', 'amount', 'nominal', 'total'],
  since_on: ['sejak tanggal', 'sejak', 'tanggal', 'since', 'date'], note: ['catatan', 'note', 'keterangan'], item: ['barang', 'item'], kg: ['berat', 'weight', 'kg', 'jumlah kg'],
};
const NEEDED: Record<ImportPart, string[]> = { farmers: ['name'], buyers: ['name'], debts: ['who', 'name', 'amount_rp'], stock: ['item', 'kg'] };
const WHO = { buyer: ['pembeli', 'buyer', 'pembeli berutang ke pabrik', 'buyer owes the mill'], farmer: ['petani', 'kasbon', 'farmer', 'petani punya kasbon', 'farmer has an advance'], owed: ['pabrik', 'mill', 'pabrik berutang ke petani', 'mill owes the farmer'] };
const ITEMS: Record<Item, string[]> = { paddy: ['gabah', 'paddy'], rice: ['beras', 'rice'], broken: ['menir', 'broken', 'broken rice'], bran: ['dedak', 'bekatul', 'bran'], husk: ['sekam', 'husk'] };
/** Rows with a name like this are the examples of the sample file. */
export const EXAMPLE = /^(contoh|example)\b/i;

const key = (v: Cell | undefined) => String(v ?? '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const pickOf = <K extends string>(choices: Record<K, string[]>, v: Cell): K | undefined => (Object.keys(choices) as K[]).find((k) => choices[k].includes(key(v)));
const isEmpty = (v: Cell | undefined) => v == null || String(v).trim() === '';
/** Signs that turn text around or hide in it. The database refuses them too. */
const HIDDEN = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;

/** 1.250.000, 1,250,000, "Rp 75.000" and 22,5 are all numbers. */
export function numberOf(v: Cell): number | null {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/rp|kg|\s/gi, '');
  if (!/^-?[\d.,]+$/.test(s)) return null;
  const groups = /^-?\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s.replace(/\.(?=.*,)/g, '').replace(',', '.');
  return Number.isFinite(Number(groups)) ? Number(groups) : null;
}
/** A day from Excel (a number of days since 1900), 2026-12-31 or 31/12/2026. */
export function dateOf(v: Cell): string | null {
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.round(v - 25569) * 864e5).toISOString().slice(0, 10) : null;
  const text = String(v).trim(), [, y, m, d] = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text) ?? [], [, day, month, year] = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text) ?? [];
  const iso = [y ?? year, m ?? month, d ?? day].map((x) => String(x).padStart(2, '0')).join('-');
  // The 31st of February is no day: it comes back as another one.
  return Number.isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso ? null : iso;
}

interface Reader { text(name: string, most: number, must?: boolean): string | null; number(name: string, must?: boolean): number | null; day(name: string): string | null; choice<K extends string>(name: string, of: Record<K, string[]>): K | undefined }

/** Goes through the sheets and says what would come in. `data` is what this mill already has; `stock` what it has in the warehouse. */
export function checkImport(sheets: ReadSheet[], { data, mill, stock, today, t }: { data: OrgData; mill: Id; stock: Record<Item, number>; today: string; t: <K extends keyof Words>(k: K) => Words[K] }): Checked {
  const err = t('impErr'), problems: Problem[] = [], none = () => ({ farmers: 0, buyers: 0, debts: 0, stock: 0 });
  const out: Checked = { rows: { farmers: [], buyers: [], advances: [], debts: [], stock: [] }, fresh: none(), known: none(), problems, sheets: 0 };
  // Everybody who is known by now, by name: on this mill, and in the rows that were read before.
  const people = (rows: { id: Id; name: string; mill_id: Id; deleted_at?: string | null }[]) => new Map(rows.filter((r) => r.mill_id === mill && !r.deleted_at).map((r) => [r.name.trim().toLowerCase(), r.id]));
  const ids = { farmers: people(data.farmers), buyers: people(data.buyers) };
  const addPerson = (part: 'farmers' | 'buyers', name: string, more: Row = {}) => {
    const id = uuid();
    ids[part].set(name.toLowerCase(), id);
    out.rows[part].push({ id, name, ...more });
    out.fresh[part]++;
    return id;
  };
  const READ: Record<ImportPart, (r: Reader) => void> = {
    farmers: (r) => {
      const name = r.text('name', 80, true)!, village = r.text('village', 80), phone = r.text('phone', 30);
      if (ids.farmers.has(name.toLowerCase())) out.known.farmers++; else addPerson('farmers', name, { village, phone });
    },
    buyers: (r) => {
      const name = r.text('name', 80, true)!, phone = r.text('phone', 30), limit = r.number('limit_rp'), days = r.number('pay_days');
      if (ids.buyers.has(name.toLowerCase())) out.known.buyers++; else addPerson('buyers', name, { phone, limit_rp: limit && Math.round(limit), pay_days: days && Math.round(days) });
    },
    debts: (r) => {
      const who = r.choice('who', WHO)!, name = r.text('name', 80, true)!, amount_rp = Math.round(r.number('amount_rp', true)!), note = r.text('note', 200), since_on = r.day('since_on') ?? today;
      const part = who === 'buyer' ? 'buyers' as const : 'farmers' as const, id = ids[part].get(name.toLowerCase()) ?? addPerson(part, name);
      if (who === 'farmer') out.rows.advances.push({ id: uuid(), farmer_id: id, amount_rp, note });
      else out.rows.debts.push({ id: uuid(), [who === 'buyer' ? 'buyer_id' : 'farmer_id']: id, amount_rp, since_on, note });
      out.fresh.debts++;
    },
    stock: (r) => {
      const item = r.choice('item', ITEMS)!, kg = Math.round((r.number('kg', true)! - stock[item]) * 10) / 10;
      if (!kg) out.known.stock++; else { out.rows.stock.push({ id: uuid(), item, kg, note: t('pages').import[0] }); out.fresh.stock++; }
    },
  };

  for (const part of IMPORT_PARTS) {
    const sheet = sheets.find((s) => SHEETS[part].includes(key(s.name)));
    if (!sheet) continue;
    out.sheets++;
    const [head = [], ...rows] = sheet.rows, at = new Map(Object.entries(COLUMNS).map(([name, known]) => [name, head.findIndex((h) => known.includes(key(h)))]));
    const labels: Record<string, string> = t('impColumns')[part], missing = NEEDED[part].filter((name) => at.get(name) === -1);
    const filled = rows.map((cells, i) => ({ cells, row: i + 2 })).filter(({ cells }) => cells.some((c) => !isEmpty(c)) && !EXAMPLE.test(String(cells[at.get('name')!] ?? '')));
    if (missing.length || filled.length > MOST[part]) {
      problems.push({ part, row: 0, text: missing.length ? err.columns(missing.map((name) => labels[name]).join(', ')) : err.many(MOST[part]) });
      continue;
    }
    const seen = new Set<string>();
    for (const { cells, row } of filled) {
      const say = (text: string) => { throw Object.assign(new Error(text), { ours: true }); };
      const value = (name: string): Cell => (at.get(name)! >= 0 ? cells[at.get(name)!] ?? null : null);
      const reader: Reader = {
        text(name, most, must = false) {
          const v = isEmpty(value(name)) ? '' : String(value(name)).trim();
          if (!v) return must ? say(err.empty(labels[name])) as never : null;
          if (v.length > most) say(err.long(labels[name]));
          if (HIDDEN.test(v)) say(err.letters(labels[name]));
          return v;
        },
        number(name, must = false) {
          if (isEmpty(value(name))) return must ? say(err.empty(labels[name])) as never : null;
          const v = numberOf(value(name));
          if (v == null) return say(err.number(labels[name])) as never;
          if (v < 0 || (must && !v && name !== 'kg')) say(err.low(labels[name]));
          return v;
        },
        day(name) {
          if (isEmpty(value(name))) return null;
          const v = dateOf(value(name));
          return !v || v > today || v < '2000-01-01' ? say(err.date(labels[name])) as never : v;
        },
        choice(name, of) {
          if (isEmpty(value(name))) say(err.empty(labels[name]));
          return pickOf(of, value(name)) ?? say(err.choice(labels[name])) as never;
        },
      };
      try {
        const same = part === 'debts' ? '' : key(value(part === 'stock' ? 'item' : 'name'));
        if (same && seen.has(same)) say(err.twice(labels[part === 'stock' ? 'item' : 'name']));
        seen.add(same);
        READ[part](reader);
      } catch (e: any) {
        if (!e.ours) throw e;
        problems.push({ part, row, text: e.message });
      }
    }
  }
  return out;
}
