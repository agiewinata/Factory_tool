// Reads the cells of an Excel file (.xlsx) in the browser. The file can come from anybody, so this only takes out text and numbers:
// no macros, formulas, links or document types, and it stops early at anything that is too big. What the cells mean is in import.ts.
import { strFromU8, unzipSync } from 'fflate';

export type Cell = string | number | boolean | null;
export interface ReadSheet { name: string; rows: Cell[][] }
/** Why a file was refused, for the words on screen. */
export type Why = 'notExcel' | 'tooBig' | 'formula';
export class BadFile extends Error {
  why: Why;
  constructor(why: Why) { super(why); this.why = why; }
}

const MB = 1_000_000;
const MOST = { file: 3 * MB, opened: 25 * MB, rows: 2001, columns: 20, letters: 300, texts: 100_000 };
const WANTED = /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w-]+\.xml)$/;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(\w{2,4}));/gi, (all, dec, hex, name) => {
  const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0;
  return name ? ENTITIES[name] ?? all : code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
});
const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]{0,300})"`).exec(tag)?.[1] ?? '';

/** All the parts of the file that hold cells, as text. */
function open(bytes: Uint8Array): Map<string, string> {
  if (bytes.length > MOST.file) throw new BadFile('tooBig');
  let total = 0, files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: ({ name, originalSize }) => {
      if (/vbaProject|macrosheets|\.bin$/i.test(name)) throw new BadFile('formula');
      if (!WANTED.test(name)) return false;
      total += originalSize;
      if (total > MOST.opened) throw new BadFile('tooBig');
      return true;
    } });
  } catch (e) { throw e instanceof BadFile ? e : new BadFile('notExcel'); }
  const parts = new Map(Object.entries(files).map(([name, file]) => [name, strFromU8(file)]));
  if (!parts.has('xl/workbook.xml')) throw new BadFile('notExcel');
  for (const text of parts.values()) if (/<!(DOCTYPE|ENTITY)/i.test(text)) throw new BadFile('formula');
  return parts;
}

/** The pieces of text that many cells share. */
function sharedTexts(xml = ''): string[] {
  const texts: string[] = [];
  for (const item of xml.split(/<(?:\w+:)?si\b/).slice(1, MOST.texts)) texts.push(textOf(item));
  return texts;
}
const textOf = (xml: string) => plain([...xml.matchAll(/<(?:\w+:)?t(?:\s[^<>]*)?>([^<]*)</g)].map((m) => m[1]).join('')).slice(0, MOST.letters);

/** A1 is 0, B1 is 1, AA1 is 26. */
const columnOf = (ref: string) => [...(/^[A-Z]{1,3}/.exec(ref)?.[0] ?? '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

function cellOf(xml: string, texts: string[]): Cell {
  const type = attribute(xml.slice(0, xml.indexOf('>')), 't'), value = /<(?:\w+:)?v(?:\s[^<>]*)?>([^<]*)</.exec(xml)?.[1];
  if (type === 'inlineStr') return textOf(xml) || null;
  if (value === undefined) return null;
  if (type === 's') return texts[Number(value)] || null;
  if (type === 'b') return value === '1';
  if (type === 'str' || type === 'e') return plain(value).slice(0, MOST.letters);
  return Number.isFinite(Number(value)) ? Number(value) : null;
}
function rowsOf(xml: string, texts: string[]): Cell[][] {
  const rows: Cell[][] = [];
  for (const row of xml.split(/<(?:\w+:)?row\b/).slice(1)) {
    if (rows.length >= MOST.rows) throw new BadFile('tooBig');
    const cells: Cell[] = [];
    for (const cell of row.split(/<(?:\w+:)?c(?=[\s>/])/).slice(1)) {
      const ref = attribute(cell.slice(0, Math.max(0, cell.indexOf('>'))), 'r'), at = ref ? columnOf(ref) : cells.length;
      if (at >= 0 && at < MOST.columns) cells[at] = cellOf(cell, texts);
    }
    rows.push(Array.from(cells, (c) => c ?? null));
  }
  return rows;
}

/** Every sheet of the file with its rows. */
export function readXlsx(bytes: Uint8Array): ReadSheet[] {
  const parts = open(bytes), texts = sharedTexts(parts.get('xl/sharedStrings.xml'));
  const files = new Map([...(parts.get('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<(?:\w+:)?Relationship\b[^<>]*>/g)].map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target').replace(/^\/?(xl\/)?/, 'xl/')]));
  return [...parts.get('xl/workbook.xml')!.matchAll(/<(?:\w+:)?sheet\b[^<>]*>/g)].slice(0, 20).flatMap(([tag]) => {
    const xml = parts.get(files.get(attribute(tag, 'r:id')) ?? '');
    return xml ? [{ name: plain(attribute(tag, 'name')), rows: rowsOf(xml, texts) }] : [];
  });
}
