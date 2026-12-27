// The QR code for 2-step login, compared with what another, well-known QR library drew for the same texts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qrGrid, qrPath } from '../../src/lib/qr.ts';

const draw = (text) => qrGrid(text).map((row) => row.map((on) => (on ? '#' : '.')).join('')).join('\n');
const LINK = 'otpauth://totp/Giling:agie%40example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXPJBSW&issuer=Giling&digits=6&period=30';

test('a small one, square by square', () => {
  assert.equal(draw('Giling'), `
#######.#..#..#######
#.....#.##.#..#.....#
#.###.#.#.#.#.#.###.#
#.###.#...##..#.###.#
#.###.#.#.#.#.#.###.#
#.....#..####.#.....#
#######.#.#.#.#######
...........##........
#..#######..##..#.###
#.##....###.#.#.#....
.#...######..##.#.###
...#...##..#......###
###.#.##......#..#..#
........#.###....#.##
#######.##..#####.#..
#.....#.#..###.#.##..
#.###.#.#.###.#..#.##
#.###.#.#####....#...
#.###.#..#....#.#.###
#.....#...#..##.#####
#######.##.#.........`.trim());
});
test('the link of an authenticator app, and the longest text', () => {
  const print = (text) => createHash('sha256').update(draw(text)).digest('hex');
  assert.equal(print(LINK), '1d42654ba7a15b110d8ed3c5224ba2b0384884ff67627063a28dba77fb52ee6a');
  assert.equal(print('xY7-'.repeat(166)), 'd4f3655c4c8c3df58a7c9dfd0ca4216e0473d1ff6af1274c8ffd1cec789c5714');
  assert.throws(() => qrGrid('x'.repeat(667)), /too long/);
});
test('as a picture: every dark square once, with the empty edge around it', () => {
  const { size, path } = qrPath(LINK), grid = qrGrid(LINK);
  assert.equal(size, grid.length + 8);
  assert.equal(path.match(/M/g).length, grid.flat().filter(Boolean).length);
  assert.match(path, /^M4 4h1v1h-1z/);
});
