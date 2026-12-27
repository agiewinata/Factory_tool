// Keeps a copy of the app on the phone, so it opens with no signal. `npm run build` fills in the two values
// below and puts the result in out/sw.js (scripts/finish-build.mjs). It only keeps the app's own files:
// records are kept by src/lib/db.ts.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'giling-' + VERSION;
const mine = new Set(FILES);

/** Some hosts redirect /page.html to /page; a browser refuses a redirected copy as the answer for a page, so make it plain. */
const plain = async (r) => (r.redirected ? new Response(await r.blob(), { status: r.status, headers: r.headers }) : r);

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async (path) => {
    const r = await fetch(new Request(path, { cache: 'reload' }));
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    await cache.put(path, await plain(r));
  }));
  await self.skipWaiting(); // a new version takes over at once; the page then reloads itself (src/lib/offline.ts)
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Older copies go, also the ones from before the app was moved to Next.js.
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  // Any page opens the app itself, except the plain pages (privacy notice, staff guide).
  const path = mine.has(url.pathname) ? url.pathname : request.mode === 'navigate' ? '/' : null;
  if (!path) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(path)).then((r) => r || fetch(request)));
});
