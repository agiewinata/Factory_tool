// Draws a QR code: the picture an authenticator app scans to turn 2-step login on.
// Made here, on the person's own phone or computer, so the secret in it is never sent to another website.
// Follows the QR standard (ISO 18004): plain text, medium error correction, versions 1 to 20 (up to 666 letters).

// For versions 1 to 20: check bytes in each block, and how many blocks.
const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
type Grid = boolean[][];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const bits = (value: number, count: number) => range(count).map((i) => ((value >> (count - 1 - i)) & 1) === 1);

/** Where the small squares go, per version. */
function alignment(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2, last = version * 4 + 10, step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  return [6, ...range(count - 1).map((i) => last - (count - 2 - i) * step)];
}
/** How many bytes fit in a version, check bytes included. */
function capacity(version: number): number {
  const small = Math.floor(version / 7) + 2;
  const taken = version === 1 ? 0 : (25 * small - 10) * small - 55 + (version >= 7 ? 36 : 0);
  return Math.floor(((16 * version + 128) * version + 64 - taken) / 8);
}

// ------------------------------------------------------------ check bytes (Reed-Solomon)

function times(a: number, b: number): number {
  let out = 0;
  for (let i = 7; i >= 0; i--) out = ((out << 1) ^ ((out >> 7) * 0x11d)) ^ (((b >> i) & 1) * a);
  return out;
}
function checkBytes(data: number[], count: number): number[] {
  let divisor = [...Array(count - 1).fill(0), 1], root = 1;
  for (let i = 0; i < count; i++, root = times(root, 2)) divisor = divisor.map((d, j) => times(d, root) ^ (divisor[j + 1] ?? 0));
  return data.reduce((rest: number[], byte) => {
    const factor = byte ^ rest[0];
    return [...rest.slice(1), 0].map((r, i) => r ^ times(divisor[i], factor));
  }, Array(count).fill(0));
}

/** The text as bytes with their check bytes, mixed the way the standard wants. */
function codewords(text: Uint8Array, version: number): number[] {
  const all = capacity(version), blocks = BLOCKS[version - 1], check = CHECK[version - 1], room = all - blocks * check;
  const stream = [...bits(4, 4), ...bits(text.length, version < 10 ? 8 : 16), ...[...text].flatMap((b) => bits(b, 8))];
  stream.push(...Array(Math.min(4, room * 8 - stream.length)).fill(false));
  stream.push(...Array((8 - (stream.length % 8)) % 8).fill(false));
  const bytes = range(stream.length / 8).map((i) => stream.slice(i * 8, i * 8 + 8).reduce((n, bit) => n * 2 + Number(bit), 0));
  while (bytes.length < room) bytes.push(0xec, 0x11);
  bytes.length = room;

  const short = Math.floor(room / blocks), longer = room % blocks; // the last blocks hold one byte more
  let at = 0;
  const data = range(blocks).map((i) => bytes.slice(at, (at += short + (i >= blocks - longer ? 1 : 0))));
  const checks = data.map((block) => checkBytes(block, check));
  const mix = (lists: number[][], length: number) => range(length).flatMap((i) => lists.flatMap((l) => (i < l.length ? [l[i]] : [])));
  return [...mix(data, short + 1), ...mix(checks, check)];
}

// ------------------------------------------------------------ the squares

/** The fixed parts: corners, small squares, dotted lines and the version. `fixed` marks where no data may go. */
function frame(version: number): { grid: Grid; fixed: Grid } {
  const size = version * 4 + 17, blank = () => range(size).map(() => Array<boolean>(size).fill(false));
  const grid = blank(), fixed = blank();
  const put = (x: number, y: number, on: boolean) => { if (x in grid && y in grid) { grid[y][x] = on; fixed[y][x] = true; } };
  const rings = (cx: number, cy: number, reach: number, on: (distance: number) => boolean) => range(reach * 2 + 1).forEach((dy) => range(reach * 2 + 1).forEach((dx) =>
    put(cx + dx - reach, cy + dy - reach, on(Math.max(Math.abs(dx - reach), Math.abs(dy - reach))))));

  range(size).forEach((i) => { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); });
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) rings(x, y, 4, (d) => d !== 2 && d !== 4);
  const spots = alignment(version), end = spots.length - 1;
  spots.forEach((x, i) => spots.forEach((y, j) => { if (!((i === 0 && j === 0) || (i === 0 && j === end) || (i === end && j === 0))) rings(x, y, 2, (d) => d !== 1); }));
  if (version >= 7) {
    let rest = version;
    range(12).forEach(() => { rest = (rest << 1) ^ ((rest >> 11) * 0x1f25); });
    bits((version << 12) | rest, 18).reverse().forEach((on, i) => { put(size - 11 + (i % 3), Math.floor(i / 3), on); put(Math.floor(i / 3), size - 11 + (i % 3), on); });
  }
  putFormat(put, size, 0); // keeps its place free
  return { grid, fixed };
}
/** Which mask was used, written twice next to the corners. */
function putFormat(put: (x: number, y: number, on: boolean) => void, size: number, mask: number) {
  let rest = mask; // medium error correction is 00
  range(10).forEach(() => { rest = (rest << 1) ^ ((rest >> 9) * 0x537); });
  const on = bits(((mask << 10) | rest) ^ 0x5412, 15).reverse();
  range(15).forEach((i) => {
    if (i < 8) put(size - 1 - i, 8, on[i]); else put(8, size - 15 + i, on[i]);
    if (i < 8) put(8, i < 6 ? i : i + 1, on[i]); else put(i === 8 ? 7 : 14 - i, 8, on[i]);
  });
  put(8, size - 8, true);
}

/** How hard a picture is to read: long runs, blocks of one color, things that look like a corner, too dark or too light. */
function trouble(grid: Grid): number {
  const line = (row: boolean[]) => row.map(Number).join('');
  const lines = [...grid.map(line), ...grid.map((_, x) => line(grid.map((row) => row[x])))];
  const runs = lines.flatMap((l) => l.match(/0{5,}|1{5,}/g) ?? []).reduce((sum, run) => sum + run.length - 2, 0);
  const corners = lines.reduce((sum, l) => sum + (l.match(/(?=10111010000|00001011101)/g)?.length ?? 0), 0);
  const blocks = grid.reduce((sum, row, y) => sum + row.filter((on, x) => y > 0 && x > 0 && on === row[x - 1] && on === grid[y - 1][x] && on === grid[y - 1][x - 1]).length, 0);
  const dark = grid.flat().filter(Boolean).length / grid.length ** 2;
  return runs + corners * 40 + blocks * 3 + Math.floor(Math.abs(dark * 20 - 10)) * 10;
}

/** The squares of the QR code for a text: true is dark. */
export function qrGrid(text: string): Grid {
  const bytes = new TextEncoder().encode(text);
  const version = range(20).map((i) => i + 1).find((v) => bytes.length + (v < 10 ? 2 : 3) <= capacity(v) - BLOCKS[v - 1] * CHECK[v - 1]);
  if (!version) throw new Error('This text is too long for a QR code');
  const { grid, fixed } = frame(version), size = grid.length;
  const data = codewords(bytes, version).flatMap((byte) => bits(byte, 8));

  // The data goes up and down in columns two wide, from the right, around the fixed parts.
  let next = 0;
  for (let right = size - 1, up = true; right > 0; right -= right === 8 ? 3 : 2, up = !up) {
    for (const i of range(size)) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - i : i;
      if (!fixed[y][x]) grid[y][x] = data[next++] ?? false;
    }
  }
  const masked = MASKS.map((flip, mask) => {
    const out = grid.map((row, y) => row.map((on, x) => on !== (!fixed[y][x] && flip(x, y))));
    putFormat((x, y, on) => { out[y][x] = on; }, size, mask);
    return out;
  });
  return masked.reduce((best, one) => (trouble(one) < trouble(best) ? one : best));
}

/** The same as one SVG path, with the empty edge around it: <svg viewBox={`0 0 ${size} ${size}`}><path d={path} /></svg> on white. */
export function qrPath(text: string): { size: number; path: string } {
  const grid = qrGrid(text), edge = 4;
  const path = grid.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + edge} ${y + edge}h1v1h-1z`] : []))).join('');
  return { size: grid.length + edge * 2, path };
}
