// What a scale sends over its cable. Each line here is how one of the common brands writes a weight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { follow, readLine } from '../../src/lib/scale-line.ts';

test('a weight is read in the way of each brand', () => {
  for (const [line, kg, still] of [
    ['ST,GS,+  12345 kg', 12345, true], ['US,GS,+  12345 kg', 12345, false], ['ST,NT,+0003980.5kg', 3980.5, true], ['ST,GS,      0 kg', 0, true], ['ST,GS,+ 12.34 t', 12340, true],
    ['S S     12345 kg', 12345, true], ['S D     12340 kg', 12340, false], ['+01234502B', 12345, null], ['+01234511B', 1234.5, null], ['12345 kg', 12345, null], ['  7820', 7820, null], ['ww  4120.5 kg', 4120.5, null],
  ]) assert.deepEqual(readLine(line), { kg, still }, line);
});

test('what is no weight is no weight', () => {
  for (const line of ['', 'hello', 'OL,GS,+  99999 kg', 'ST,GS,- 120 kg', '-120 kg', '1e9', '999999 kg', '12 lb', 'S I', '<script>12345</script>', '12345 kg; drop table sales', '1.2.3 kg', 'x'.repeat(5000), `${'9'.repeat(400)} kg`]) assert.equal(readLine(line), null, line.slice(0, 40));
});

test('pieces of a line are put together, and a number that stays the same for two seconds is still', () => {
  const read = follow();
  assert.equal(read('ST,GS,+ 12', 0), null);
  assert.deepEqual(read('345 kg\r\nUS,GS,+ 1', 10), { kg: 12345, still: true });
  assert.deepEqual(read('2400 kg\r\n', 20), { kg: 12400, still: false }, 'this brand says it is moving');
  const plain = follow();
  assert.deepEqual(plain('\x02+01234502B\x03', 1000), { kg: 12345, still: false });
  assert.deepEqual(plain('\x02+01234502B\x03', 2500), { kg: 12345, still: false });
  assert.deepEqual(plain('\x02+01234502B\x03', 3100), { kg: 12345, still: true });
  assert.deepEqual(plain('\x02+01235002B\x03', 3200), { kg: 12350, still: false }, 'the truck moved: wait again');
});

test('a cable that only sends noise does not fill the memory, and a good line after it is read', () => {
  const read = follow();
  const from = performance.now();
  for (let i = 0; i < 2000; i++) read('\u0007#'.repeat(500), i);
  assert.ok(performance.now() - from < 2000);
  assert.deepEqual(read('\nST,GS,+ 500 kg\n', 5000), { kg: 500, still: true });
});
