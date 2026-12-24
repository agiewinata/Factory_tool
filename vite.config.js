import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The built app tells the browser exactly where it may load code and send data, so even if
// someone slipped a script into a farmer's name it would not run or reach another site.
function lockdown(mode) {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  let api = '';
  try { api = new URL(env.VITE_SUPABASE_URL).origin; } catch { /* not set: the app shows a setup message */ }
  const ws = api.replace(/^http/, 'ws');
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'", // the screens set widths and delays on single elements
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${api} ${ws} https://api.open-meteo.com`.replace(/\s+/g, ' ').trim(),
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'lockdown',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  };
}

// The app installs on a phone like a normal app and opens with no signal.
export default defineConfig(({ mode }) => ({
  plugins: [
    lockdown(mode),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Giling',
        short_name: 'Giling',
        description: 'Rice mill management',
        lang: 'id',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#000000',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
}));
