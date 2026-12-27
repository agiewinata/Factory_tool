// Keeps a copy of the app on the phone, so every page opens with no signal, and fast with a weak one. `npm run build` fills in
// the three values below and puts the result in public/sw.js (scripts/finish-build.mjs). It only keeps the app's own pages and
// files, never an answer of the API: records are kept by src/lib/storage.ts and src/lib/outbox.ts.
const VERSION = '__VERSION__';
const PAGES = __PAGES__;
const FILES = __FILES__;
const CACHE = 'giling-' + VERSION;
const pages = new Set(PAGES), files = new Set(FILES);

/** Next.js asks for the content of a page in its own format when someone taps a link; that is kept next to the page itself. */
const CONTENT = '?content';
const asContent = { RSC: '1' };

/** A plain copy: a browser refuses a redirected answer for a page. */
const plain = async (r) => (r.redirected ? new Response(await r.blob(), { status: r.status, headers: r.headers }) : r);
async function keep(cache, name, path, headers) {
  const r = await fetch(new Request(path, { cache: 'reload', headers }));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  await cache.put(name, await plain(r));
}

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all([
    ...[...PAGES, ...FILES].map((path) => keep(cache, path, path)),
    ...PAGES.map((path) => keep(cache, path + CONTENT, path, asContent)),
  ]);
  await self.skipWaiting(); // a new version takes over at once; the page then reloads itself (src/lib/offline.ts)
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name); // older copies go
  await self.clients.claim();
})()));

/** The name of the copy that answers this request, or nothing: then it goes to the server. */
function copyFor({ method, mode, headers, url }) {
  const { origin, pathname } = new URL(url);
  if (method !== 'GET' || origin !== location.origin) return null;
  if (files.has(pathname)) return pathname;
  if (!pages.has(pathname)) return null;
  if (mode === 'navigate') return pathname;
  return headers.get('RSC') === '1' && !headers.has('Next-Router-Segment-Prefetch') ? pathname + CONTENT : null;
}
self.addEventListener('fetch', (e) => {
  const name = copyFor(e.request);
  if (name) e.respondWith(caches.open(CACHE).then((cache) => cache.match(name)).then((r) => r || fetch(e.request)));
});
