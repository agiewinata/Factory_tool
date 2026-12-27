import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uuid, isRetryable, mergeRows, newestChange } from '../../src/lib/sync.ts';

test('ids look like proper UUIDs, also without randomUUID', () => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(uuid(), re);
  const keep = crypto.randomUUID;
  try {
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
    const ids = new Set(Array.from({ length: 1000 }, uuid));
    assert.equal(ids.size, 1000);
    for (const id of ids) assert.match(id, re);
  } finally {
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: keep, configurable: true });
  }
});

test('which failed saves are kept for later', () => {
  assert.equal(isRetryable({ message: 'TypeError: Failed to fetch', status: 0 }), true);
  assert.equal(isRetryable({ status: 401, code: 'PGRST301', message: 'JWT expired' }), true);
  assert.equal(isRetryable({ status: 503, message: 'busy' }), true);
  assert.equal(isRetryable({ status: 403, code: '42501', message: 'new row violates row-level security policy' }), false);
  assert.equal(isRetryable({ status: 400, code: '23514', message: 'violates check constraint' }), false);
  assert.equal(isRetryable({ status: 409, code: '23505', message: 'duplicate key' }), false);
  // a refusal that reached us without its status is still a refusal, not "no signal"
  assert.equal(isRetryable({ code: 'P0001', message: 'Hanya pemilik yang bisa membuat perusahaan baru.' }), false);
  assert.equal(isRetryable({ code: '42501', message: 'permission denied' }), false);
  // but a refusal because the login ran out is tried again
  assert.equal(isRetryable({ status: 401, code: '42501', message: 'permission denied for table farmers' }), true);
});

test('merging changed records', () => {
  const old = Date.parse('2026-10-01T00:00:00Z');
  const have = [
    { id: 'a', created_at: '2026-12-20T01:00:00+00:00', kg: 1 },
    { id: 'b', created_at: '2026-12-20T02:00:00+00:00', kg: 2 },
    { id: 'c', created_at: '2026-09-01T00:00:00Z', kg: 3 },
  ];
  const changed = [
    { id: 'b', created_at: '2026-12-20T02:00:00+00:00', kg: 2, deleted_at: '2026-12-24T00:00:00Z' },
    { id: 'd', created_at: '2026-12-24T03:00:00.5+00:00', kg: 4 },
    { id: 'a', created_at: '2026-12-20T01:00:00+00:00', kg: 1, paid: true },
  ];
  const m = mergeRows(have, changed, old);
  assert.deepEqual(m.map((r) => r.id).sort(), ['a', 'd']);
  assert.equal(m.find((r) => r.id === 'a').paid, true);
});

test('newest change time', () => {
  assert.equal(newestChange([]), null);
  assert.equal(newestChange([{ updated_at: '2026-12-24T01:00:00Z' }, { updated_at: '2026-12-24T02:00:00.250+00:00' }]), Date.parse('2026-12-24T02:00:00.250Z'));
  assert.equal(newestChange([{ id: 'x' }]), null);
});

test('anyNew: rows seen again unchanged do not count, new or changed ones do', async () => {
  const { anyNew } = await import('../../src/lib/sync.ts');
  const have = [{ id: 'a', updated_at: '2026-12-24T01:00:00Z' }, { id: 'b', updated_at: '2026-12-24T01:00:01Z' }];
  assert.equal(anyNew(have, []), false);
  assert.equal(anyNew(have, [{ id: 'a', updated_at: '2026-12-24T01:00:00Z' }]), false);
  assert.equal(anyNew(have, [{ id: 'a', updated_at: '2026-12-24T01:00:05Z' }]), true);
  assert.equal(anyNew(have, [{ id: 'c', updated_at: '2026-12-24T01:00:00Z' }]), true);
  assert.equal(anyNew(undefined, [{ id: 'c', updated_at: 'x' }]), true);
});

test('the same sums are not worked out twice for one copy of the data', async () => {
  const M = await import('../../src/lib/model.ts');
  const data = { orders: [{ id: 'o', mill_id: 'm', kg: 10, created_at: new Date().toISOString() }], orderStatus: [], sales: [], advances: [], advBal: [{ farmer_id: 'f', left_rp: 5 }], buys: [] };
  assert.equal(M.orderRows(data, ['m']), M.orderRows(data, ['m']));
  assert.notEqual(M.orderRows(data, ['m']), M.orderRows(data, ['x']));
  assert.equal(M.advanceLeft(data), M.advanceLeft(data));
  assert.notEqual(M.advanceLeft(data), M.advanceLeft({ ...data }), 'a new copy is worked out again');
});
