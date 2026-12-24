// The font ships with the app (latin letters only), so it shows with no signal and loads no outside site.
import './fonts.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { start } from './app.js';

// Never run inside another site's frame, where a hidden page could trick a tap.
let framed = true;
try { framed = window.top !== window.self; } catch { /* a cross-site frame */ }
if (framed) {
  document.body.textContent = '';
} else {
  registerSW({ immediate: true });
  start();
}
