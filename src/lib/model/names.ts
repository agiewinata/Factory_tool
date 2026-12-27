// Finding a farmer or buyer by what someone typed, also with a letter wrong: "narti" finds Bu Narti, "Pak Rahmad" finds Pak Rahmat.

interface Named { id: string; name: string }
export interface Found<P extends Named> { person: P; /** The name is only nearly the same. */ near: boolean }

/** The name without capitals, dots and the word in front: "Bpk. Rahmat" and "Pak Rahmat" are both "rahmat". */
const bare = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/^\s*(pak|bpk|bapak|bu|ibu|haji|hajah|h|hj|mas|mbak|cv|ud|pt|toko)\s+(?=\S)/, '').replace(/\s+/g, ' ').trim();

/** How many letters have to change to get from one word to the other. */
function lettersOff(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** One wrong letter in a short name, two in a long one. */
const nearly = (a: string, b: string) => Math.min(a.length, b.length) >= 3 && lettersOff(a, b) <= (Math.min(a.length, b.length) >= 6 ? 2 : 1);

/** Is this exactly the name of someone we know, apart from capitals and spaces? */
export const sameName = <P extends Named>(people: P[], typed: string): P | undefined => {
  const name = typed.trim().replace(/\s+/g, ' ').toLowerCase();
  return people.find((p) => p.name.trim().replace(/\s+/g, ' ').toLowerCase() === name);
};
/** The people whose name has what was typed in it first, then the ones whose name is nearly the same. */
export function findPeople<P extends Named>(people: P[], typed: string, most = 8): Found<P>[] {
  const words = typed.trim().toLowerCase(), core = bare(typed);
  if (!words) return [];
  const fits = people.filter((p) => p.name.toLowerCase().includes(words) || (core && bare(p.name).includes(core)));
  const near = people.filter((p) => !fits.includes(p) && core && nearly(bare(p.name), core));
  const starts = (p: P) => (bare(p.name).startsWith(core) ? 0 : 1);
  return [...fits.sort((a, b) => starts(a) - starts(b)).map((person) => ({ person, near: false })), ...near.map((person) => ({ person, near: true }))].slice(0, most);
}
