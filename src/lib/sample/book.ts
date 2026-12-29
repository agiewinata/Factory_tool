// The book of the sample mill: every record and change in the order they happened, and what is in the warehouse and the cash box by then.
// Nothing gets in that has not happened yet, so at eight in the morning the mill has only just started.
import type { Id, Item, Lang } from '../types';
import type { Table } from '../records';
import { addDays, dayKey } from '../model/time.ts';
import { chance, type Chance } from './chance.ts';
import { BUYERS, FARMERS, type Staff } from './facts.ts';

type Row = Record<string, any>;
/** One line of the book: a new record, or (with `change`) new values for an old one. */
export interface Step { at: string; by: Staff; table: Table; id: Id; row: Row; change?: true }
export interface SampleInput {
  orgId: Id; millId: Id; now: number; days: number; lang: Lang; newId: () => Id;
  /** Is there more than the owner? On a real server everything in the sample is written down by its owner. */
  hasStaff?: boolean;
}

export interface Book extends SampleInput, Chance {
  steps: Step[];
  farmers: Id[]; buyers: Id[];
  /** The farmers, the one who came longest ago first. */
  line: Id[];
  stock: Record<Item, number>;
  /** What is in the cash box. */
  cash: number;
  /** What each farmer still owes on advances. */
  owes: Map<Id, number>;
  /** The time it is `ago` days ago at some hour (8.5 is half past eight), in Jakarta. */
  time: (ago: number, hour: number) => string;
  /** The day it is `ago` days ago. */
  day: (ago: number) => string;
  /** That day, or the working day before it: on Sundays the mill is closed, unless today is one. */
  workday: (ago: number) => number;
  add: (table: Table, by: Staff, at: string, row: Row) => Row;
  change: (table: Table, by: Staff, at: string, id: Id, row: Row) => void;
}

export function openBook(input: SampleInput): Book {
  const today = dayKey(input.now), steps: Step[] = [];
  const day = (ago: number) => addDays(today, -ago);
  const isSunday = (ago: number) => ago > 0 && new Date(`${day(ago)}T12:00:00Z`).getUTCDay() === 0;
  const note = (step: Step) => { if (Date.parse(step.at) <= input.now) steps.push(step); };
  const farmers = FARMERS.map(input.newId);
  return {
    ...input, ...chance(20261228), steps, day,
    farmers, buyers: BUYERS.map(input.newId), line: [...farmers],
    stock: { paddy: 31000, rice: 14500, broken: 600, bran: 1400, husk: 3200 }, cash: 24500000, owes: new Map(),
    time: (ago, hour) => new Date(Date.parse(`${day(ago)}T00:00:00+07:00`) + Math.round(hour * 60) * 60000).toISOString(),
    workday: (ago) => (isSunday(ago) ? ago + 1 : ago),
    add: (table, by, at, values) => {
      const row = { id: input.newId(), ...values };
      note({ at, by, table, id: row.id, row });
      return row;
    },
    change: (table, by, at, id, row) => note({ at, by, table, id, row, change: true }),
  };
}
