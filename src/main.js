// The font ships with the app (latin letters only), so it shows with no signal and loads no outside site.
import './fonts.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';

if (import.meta.env.VITE_PREVIEW === '1') {
  // The stand-alone preview: the sample mill is put in this browser before the app (and its login) starts.
  // It is shown inside a viewer's frame, so the frame rule and the offline worker are left out here.
  import('./preview.js')
    .then(async (pv) => {
      const ref = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0];
      await pv.seed(`sb-${ref}-auth-token`);
      const db = await import('./db.js');
      db.usePreview(pv);
      (await import('./app.js')).start();
    })
    .catch((e) => { document.body.textContent = 'Preview could not start: ' + e.message; });
} else {
  // Never run inside another site's frame, where a hidden page could trick a tap.
  let framed = true;
  try { framed = window.top !== window.self; } catch { /* a cross-site frame */ }
  if (framed) {
    document.body.textContent = '';
  } else {
    registerSW({ immediate: true });
    import('./app.js').then((m) => m.start());
  }
}
