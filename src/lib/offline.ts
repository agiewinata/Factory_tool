// Opening with no signal: the built app keeps a copy of itself on the phone (public files listed in /sw.js,
// which scripts/finish-build.mjs writes after `next build`). While you work on it with `npm run dev` this is off.
export function registerOffline() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  let reloading = false;
  // A newer version took over: show it straight away.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('/sw.js').catch(() => { /* plain http or blocked: the app still works with signal */ });
}
