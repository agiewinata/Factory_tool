// The sample mills: some months of mills that never existed, worked out day by day, so every page tells the same story.
// Purchases fill the warehouse, milling empties it, sales bring in the money that pays for the next purchases.
// demo.ts puts it in a real database ("try it with sample data"), preview-seed.ts in the browser (npm run demo).
import type { Id } from './types';
import { openBook, type Book, type SampleInput, type Step } from './sample/book.ts';
import { BYPRODUCTS } from './sample/facts.ts';
import type { Odd } from './sample/mills.ts';
import { advances, costs, countCash, rightNow, setUp, setUpCompany, takeOrders, type Delivery, type Task } from './sample/office.ts';
import { buyPaddy, millBatch, sell } from './sample/trade.ts';
import { dry, planLots, setUpWork, tollWork } from './sample/work.ts';

export type { Step } from './sample/book.ts';
export { COMPANY } from './sample/facts.ts';
export { MILLS } from './sample/mills.ts';

/** Which buyers of the mill are of this kind. */
const buyersOf = ({ facts }: Book, kind: string) => facts.buyers.flatMap(([, is], i) => (is === kind ? [i] : []));
/** Less paddy in the warehouse: more is bought. */
const loads = ({ stock, maybe, sized }: Book) => (stock.paddy < sized(22000) ? 6 : stock.paddy > sized(42000) ? 3 : 4) + (maybe(0.4) ? 1 : 0);

/** A truck of rice that the buyer did not pay in time. */
const lateSale = (book: Book, ago: number): Task[] => { const { late } = book.facts; return late && book.workday(late.ago) === ago ? [[10.9, (hour) => sell(book, ago, hour, late.buyer, late.kg, { open: true })]] : []; };

/** One working day, from the first load in the morning to counting the cash box in the evening. */
function work(book: Book, ago: number, deliveries: Delivery[], { load, missing, short }: Odd, firstBatch: number, lots: ReturnType<typeof planLots>) {
  const { stock, sized } = book, shops = buyersOf(book, 'shop'), agents = buyersOf(book, 'distributor');
  const truckload = (hour: number) => sell(book, ago, hour, book.pick(agents), sized(book.round(4500, 6800), 50));
  const tasks: Task[] = [
    ...Array.from({ length: loads(book) }, (_, i): Task => [6.4 + i * 1.3 + book.next(), (hour) => buyPaddy(book, ago, hour, i === 1 ? load : undefined)]),
    [firstBatch, (hour) => millBatch(book, ago, hour)],
    [12.7 + book.next() / 2, (hour) => millBatch(book, ago, hour, missing)],
    [16 + book.next() / 2, (hour) => millBatch(book, ago, hour), () => stock.paddy > sized(24000)],
    ...deliveries.map(({ buyer, kg, price, order }): Task => [8.1, (hour) => sell(book, ago, hour, buyer, kg, { price, order })]),
    [7.7, truckload, () => !deliveries.length && stock.rice > sized(9000)],
    [13.9, truckload, () => stock.rice > sized(15000)],
    ...[10.2, 14.8].map((about): Task => [about + book.next() / 2, (hour) => sell(book, ago, hour, book.pick(shops), sized(book.round(250, 1200), 25))]),
    ...BYPRODUCTS.map(([item, from, price, buyer]): Task => [15.4, (hour) => sell(book, ago, hour, book.facts.buyers.length + buyer, Math.floor(stock[item] / 100) * 100, { item, price }), () => stock[item] > sized(from)]),
    ...advances(book, ago), ...costs(book, ago), ...tollWork(book, lots, ago), ...lateSale(book, ago),
    [17.8, (hour) => countCash(book, ago, hour, short), () => !!short || ago % 3 === 1],
  ];
  for (const [hour, run, needed] of tasks.sort(([a], [b]) => a - b)) {
    if (Date.parse(book.time(ago, hour)) <= book.now && (needed?.() ?? true)) run(hour);
  }
}

/** Everything that happened at one sample mill in the last `days` days, up to now, oldest first. The `first` mill also holds what is the company's. */
export function sampleSteps(input: SampleInput, machines: { id: Id; name: string }[], first = true): Step[] {
  const book = openBook(input), deliveriesOn = takeOrders(book);
  if (first) setUpCompany(book);
  setUp(book, machines);
  setUpWork(book);
  const lots = planLots(book);
  const workdays = Array.from({ length: input.days }, (_, ago) => ago).filter((ago) => book.workday(ago) === ago);
  const hourNow = (input.now - Date.parse(book.time(0, 0))) / 3600000;
  for (const ago of [...workdays].reverse()) {
    // Today one batch is always done, also when the sample is opened at night: the mill then ran through it.
    work(book, ago, deliveriesOn(ago), input.facts.odd[workdays.indexOf(ago)] ?? {}, ago ? 9 + book.next() / 2 : Math.min(9.2, Math.max(0, hourNow - 0.5)), lots);
  }
  rightNow(book);
  dry(book);
  return book.steps.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}
