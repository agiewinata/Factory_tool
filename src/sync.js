// Small helpers for saving and syncing, kept free of browser and database code so they can be tested.

/** A random id. crypto.randomUUID only works on https or localhost, so fall back for a phone on plain http. */
export function uuid() {
  if (globalThis.crypto?.randomUUID) {
    try { return crypto.randomUUID(); } catch { /* not a secure page */ }
  }
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Should a failed save be tried again later? Yes when the server could not be reached, was busy,
 * or the login had run out. No when the server said the record itself is wrong or not allowed.
 */
export function isRetryable(e) {
  if (!e) return true;
  const st = Number(e.status ?? 0);
  if (st === 401 || st === 408 || st === 429 || st >= 500) return true; // 401: the login ran out, so try again after renewing it
  if (/^PGRST30[0-3]$/.test(e.code || '')) return true; // login token missing or expired
  // A database error code (like 42501 or 23514) means the server answered and said no.
  if (/^[0-9A-Z]{5}$/.test(e.code || '')) return false;
  if (!st) return true;
  return /fetch|network|load failed|timeout|jwt/i.test(`${e.message || ''} ${e.details || ''}`);
}

/** Add changed records to the ones we have: replace by id, drop hidden ones and ones older than the cutoff. */
export function mergeRows(have, changed, cutoffMs) {
  const map = new Map((have || []).map((r) => [r.id, r]));
  for (const r of changed || []) {
    if (r.deleted_at) map.delete(r.id);
    else map.set(r.id, r);
  }
  return [...map.values()].filter((r) => Date.parse(r.created_at) >= cutoffMs);
}

/** The newest change time among these records, or null if they carry none. */
export function newestChange(rows) {
  let best = null;
  for (const r of rows || []) {
    if (!r.updated_at) return null; // the database has no change times yet: load everything
    const t = Date.parse(r.updated_at);
    if (best == null || t > best) best = t;
  }
  return best;
}

/** Are any of these downloaded rows new or different from the copy we have? (The download looks back
 * a minute to be safe, so the same rows often come again unchanged.) */
export function anyNew(have, changed) {
  if (!changed || !changed.length) return false;
  const seen = new Map((have || []).map((r) => [r.id, r.updated_at]));
  return changed.some((r) => seen.get(r.id) !== r.updated_at);
}
