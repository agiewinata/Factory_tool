import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The built app tells the browser exactly where it may load code and send data, so even if
// someone slipped a script into a farmer's name it would not run or reach another site.
function lockdown(mode) {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  let api = '';
  try { api = new URL(env.VITE_SUPABASE_URL).origin; } catch { /* not set: the app shows a setup message */ }
  const ws = api.replace(/^http/, 'ws');
  // The stand-alone preview takes its font from Google Fonts (the viewer allows it) instead of shipping it.
  const pv = mode === 'preview';
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    pv ? "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com" : "style-src 'self'",
    "style-src-attr 'unsafe-inline'", // the screens set widths and delays on single elements
    "img-src 'self' data: blob:",
    pv ? "font-src 'self' https://fonts.gstatic.com" : "font-src 'self'",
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
  // The stand-alone preview (npm run build:preview) is served from any folder, so its paths are relative.
  base: mode === 'preview' ? './' : '/',
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
  plugins: [
    lockdown(mode),
    mode === 'preview' && {
      name: 'preview-note',
      transformIndexHtml: () => [
        { tag: 'link', attrs: { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap' }, injectTo: 'head' },
        { tag: 'style', children: "*:not(code):not(pre):not(kbd){font-family:'Geist','Geist Variable',system-ui,-apple-system,sans-serif!important}", injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'claude:search', content: 'A working preview of Giling, a rice mill app for phone and computer, filled with a sample mill. Record paddy purchases, milling and sales, see stock and profit, approve big payments, count the cash, check warning signs, add mills, track permits and see the tax due. Black text on white, in Indonesian and English.' }, injectTo: 'head' },
      ],
    },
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
