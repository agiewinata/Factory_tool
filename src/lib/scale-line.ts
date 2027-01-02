// What a scale says over its cable, as a weight. Every brand talks in its own way; these are the common ones:
//   ST,GS,+  12345 kg          many indicators (A&D, CAS, Keli ...): ST is still, US is moving, GS with the truck, NT without what was set to zero
//   S S   12345 kg             Mettler Toledo: S is still, D is moving
//   <STX>+012345 2 1B<ETX>     Yaohua XK3190: six digits, where the decimal point goes, and a check
//   12345 kg                   only a number
export interface Weight { kg: number; /** Null: this scale does not say. */ still: boolean | null }

const KILOS: Record<string, number> = { kg: 1, '': 1, t: 1000, g: 0.001 };
const weigh = (digits: string, unit = ''): number | null => {
  const factor = KILOS[unit.toLowerCase()], kg = Number(digits.replace(/\s/g, ''));
  return factor && digits.trim() && Number.isFinite(kg) ? Math.round(kg * factor * 10) / 10 : null;
};
const SHAPES: [RegExp, (m: RegExpExecArray) => { digits: string; unit?: string; still: boolean | null }][] = [
  [/^(ST|US|OL)[,;]\s*(?:GS|NT|TR|G|N|T)?[,;]?\s*([+-]?\s*[\d.]{1,9})\s*(kg|t|g)?$/i, (m) => ({ digits: m[1].toUpperCase() === 'OL' ? 'x' : m[2], unit: m[3], still: m[1].toUpperCase() === 'ST' })],
  [/^S\s+([SD])\s+([+-]?[\d.]{1,9})\s*(kg|t|g)?$/i, (m) => ({ digits: m[2], unit: m[3], still: m[1].toUpperCase() === 'S' })],
  [/^([+-]\d{6})([0-4])[0-9A-F]{2}$/i, (m) => ({ digits: String(Number(m[1]) / 10 ** Number(m[2])), still: null })],
  [/^(?:wn|ww|g|n)?\s*([+-]?\s*\d[\d.]{0,8})\s*(kg|t|g)?$/i, (m) => ({ digits: m[1], unit: m[2], still: null })],
];
/** One line of a scale. Null: it is no weight. */
export function readLine(line: string): Weight | null {
  const text = line.trim();
  for (const [shape, take] of SHAPES) {
    const m = shape.exec(text);
    if (!m) continue;
    const { digits, unit, still } = take(m), kg = weigh(digits, unit ?? '');
    return kg == null || kg < 0 || kg > 100000 ? null : { kg, still };
  }
  return null;
}

const STILL_AFTER = 2000;
/** Follows one scale: feed it what comes in, and it gives back the last whole weight. One that does not say whether it is still is still after two seconds of the same number. */
export function follow() {
  let rest = '', last: number | null = null, since = 0;
  return (text: string, now = Date.now()): { kg: number; still: boolean } | null => {
    // A line ends with a new line or an ETX. What never ends is thrown away.
    const lines = (rest + text).split(/[\r\n\x02\x03]+/);
    rest = lines.pop()!.slice(-80);
    const weight = lines.map(readLine).findLast((w) => w);
    if (!weight) return null;
    if (weight.kg !== last) { last = weight.kg; since = now; }
    return { kg: weight.kg, still: weight.still ?? now - since >= STILL_AFTER };
  };
}
