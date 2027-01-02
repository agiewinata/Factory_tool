// The book of the sample mill: every record and change in the order they happened, and what is in the warehouse and the cash box by then.
// Nothing gets in that has not happened yet, so at eight in the morning the mill has only just started.
import type { Id, Item, Lang } from '../types';
import type { Table } from '../records';
import { addDays, dayKey } from '../model/time.ts';
import { chance, type Chance } from './chance.ts';
import type { MillFacts, Staff } from './mills.ts';

type Row = Record<string, any>;
/** One line of the book: a new record, or (with `change`) new values for an old one. */
export interface Step { at: string; by: Staff; table: Table; id: Id; row: Row; change?: true }
export interface SampleInput {
  orgId: Id; millId: Id; /** Which mill of mills.ts. */ facts: MillFacts; now: number; days: number; lang: Lang; newId: () => Id;
  /** Is there more than the owner? On a real server everything in the sample is written down by its owner. */
  hasStaff?: boolean;
}

export interface Book extends SampleInput, Chance {
  steps: Step[];
  farmers: Id[]; buyers: Id[]; /** Whose paddy is milled for a fee. */ owners: Id[];
  /** Chance for what came into the sample later, so it does not move what was there. */
  side: Chance;
  /** The sensor in the dryer, and the sheet of the last batch that was measured. */
  sensor?: Id; sheet?: Id;
  /** The farmers, the one who came longest ago first. */
  line: Id[];
  /** Kilos or rupiah that fit the size of this mill, rounded. */
  sized: (amount: number, step?: number) => number;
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
  const { size, name } = input.facts, sized = (amount: number, step = 1) => Math.round((amount * size) / step) * step;
  const farmers = input.facts.farmers.map(input.newId);
  return {
    ...input, ...chance(20261228 + name.length * 7), steps, day, sized,
    farmers, buyers: input.facts.buyers.map(input.newId), owners: input.facts.toll.owners.map(input.newId), side: chance(8012 + name.length * 31), line: [...farmers],
    stock: { paddy: sized(31000, 100), rice: sized(14500, 100), broken: sized(600, 10), bran: sized(1400, 10), husk: sized(3200, 10) }, cash: sized(24500000, 100000), owes: new Map(),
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
