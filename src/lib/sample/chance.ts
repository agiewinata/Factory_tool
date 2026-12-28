// Chance that comes out the same every time (mulberry32, a small well-known random number generator),
// so the sample mill has the same past whenever it is opened on the same day.
export function chance(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const between = (from: number, to: number) => from + next() * (to - from);
  return {
    next, between,
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    /** A number between two others, rounded to steps: 25 for prices, 50 for sacks. */
    round: (from: number, to: number, step = 1) => Math.round(between(from, to) / step) * step,
    maybe: (odds: number) => next() < odds,
  };
}
export type Chance = ReturnType<typeof chance>;
