// The sample mill: some months of a mill that never existed, worked out day by day, so every page tells the same story.
// Purchases fill the warehouse, milling empties it, sales bring in the money that pays for the next purchases.
// demo.ts puts it in a real database ("try it with sample data"), preview-seed.ts in the browser (npm run demo).
import type { Id } from './types';
import { openBook, type Book, type SampleInput, type Step } from './sample/book.ts';
import { BUYERS, BYPRODUCTS } from './sample/facts.ts';
import { advances, costs, countCash, rightNow, setUp, takeOrders, type Delivery, type Task } from './sample/office.ts';
import { buyPaddy, millBatch, sell, type Load } from './sample/trade.ts';

export type { Step } from './sample/book.ts';
export { COMPANY, STAFF } from './sample/facts.ts';

const numbers = (kind: string) => BUYERS.flatMap(([, is], i) => (is === kind ? [i] : []));
const SHOPS = numbers('shop'), AGENTS = numbers('distributor');

/** What makes a day different from the others: an odd load, rice that is missing after milling, cash that is short. */
interface Odd { load?: Load; missing?: number; short?: number }
/** By working days ago. A few things for the warning signs and the list of changes; more would look like a mill with nothing but trouble. */
const ODD: Record<number, Odd> = { 1: { short: 150000 }, 2: { load: { gross: 4380, typed: 3480 } }, 3: { missing: 5.2 }, 4: { load: { twice: true } }, 5: { load: { gross: 3150, dearer: 1.13 } } };

/** Less paddy in the warehouse: more is bought. */
const loads = ({ stock, maybe }: Book) => (stock.paddy < 22000 ? 6 : stock.paddy > 42000 ? 3 : 4) + (maybe(0.4) ? 1 : 0);

/** One working day, from the first load in the morning to counting the cash box in the evening. */
function work(book: Book, ago: number, deliveries: Delivery[], { load, missing, short }: Odd, firstBatch: number) {
  const { stock } = book, truckload = (hour: number) => sell(book, ago, hour, book.pick(AGENTS), book.round(4500, 6800, 50));
  const tasks: Task[] = [
    ...Array.from({ length: loads(book) }, (_, i): Task => [6.4 + i * 1.3 + book.next(), (hour) => buyPaddy(book, ago, hour, i === 1 ? load : undefined)]),
    [firstBatch, (hour) => millBatch(book, ago, hour)],
    [12.7 + book.next() / 2, (hour) => millBatch(book, ago, hour, missing)],
    [16 + book.next() / 2, (hour) => millBatch(book, ago, hour), () => stock.paddy > 24000],
    ...deliveries.map(({ buyer, kg, price, order }): Task => [8.1, (hour) => sell(book, ago, hour, buyer, kg, { price, order })]),
    [7.7, truckload, () => !deliveries.length && stock.rice > 9000],
    [13.9, truckload, () => stock.rice > 15000],
    ...[10.2, 14.8].map((about): Task => [about + book.next() / 2, (hour) => sell(book, ago, hour, book.pick(SHOPS), book.round(250, 1200, 25))]),
    ...BYPRODUCTS.map(([item, from, price, buyer]): Task => [15.4, (hour) => sell(book, ago, hour, buyer, Math.floor(stock[item] / 100) * 100, { item, price }), () => stock[item] > from]),
    ...advances(book, ago), ...costs(book, ago),
    [17.8, (hour) => countCash(book, ago, hour, short), () => !!short || ago % 3 === 1],
  ];
  for (const [hour, run, needed] of tasks.sort(([a], [b]) => a - b)) {
    if (Date.parse(book.time(ago, hour)) <= book.now && (needed?.() ?? true)) run(hour);
  }
}

/** Everything that happened at the sample mill in the last `days` days, up to now, oldest first. */
export function sampleSteps(input: SampleInput, machines: { id: Id; name: string }[]): Step[] {
  const book = openBook(input), deliveriesOn = takeOrders(book);
  setUp(book, machines);
  const workdays = Array.from({ length: input.days }, (_, ago) => ago).filter((ago) => book.workday(ago) === ago);
  const hourNow = (input.now - Date.parse(book.time(0, 0))) / 3600000;
  for (const ago of [...workdays].reverse()) {
    // Today one batch is always done, also when the sample is opened at night: the mill then ran through it.
    work(book, ago, deliveriesOn(ago), ODD[workdays.indexOf(ago)] ?? {}, ago ? 9 + book.next() / 2 : Math.min(9.2, Math.max(0, hourNow - 0.5)));
  }
  rightNow(book);
  return book.steps.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}
