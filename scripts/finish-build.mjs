// Runs after `next build` (npm run build). It does two things to the finished files in out/:
// 1. Safety rules (Content-Security-Policy) in every page the app makes: the browser may only run the app's own code
//    and talk only to your Supabase and the weather service. So even if someone slipped a script into a farmer's name,
//    it would not run or reach another site.
// 2. sw.js, the list of files a phone keeps so the app opens with no signal.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import nextEnv from '@next/env';

const root = process.cwd();
const out = join(root, process.argv[2] || 'out');
const preview = process.argv[3] === 'preview';
nextEnv.loadEnvConfig(root);
const env = process.env;

const sha = (s, as) => createHash('sha256').update(s).digest(as);
const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name).slice(out.length).replaceAll('\\', '/'));

// ------------------------------------------------------------ safety rules

let api = '';
try { api = new URL(preview ? 'https://preview.invalid' : env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL).origin; } catch { /* not set: the app shows a setup message */ }
/** The page's own small start-up scripts, allowed by their fingerprint, so no other script written into the page can run. */
const fingerprints = (html) => [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${sha(m[1], 'base64')}'`);
const rules = (html) => [
  "default-src 'self'",
  ["script-src 'self'", ...new Set(fingerprints(html))].join(' '),
  preview ? "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com" : "style-src 'self'",
  "style-src-attr 'unsafe-inline'", // the screens set widths and delays on single elements
  "img-src 'self' data: blob:",
  preview ? "font-src 'self' https://fonts.gstatic.com" : "font-src 'self'",
  ['connect-src', "'self'", api, api.replace(/^http/, 'ws'), 'https://api.open-meteo.com'].filter(Boolean).join(' '),
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

let pages = 0;
for (const f of files.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(out, f), 'utf8');
  if (!html.includes('/_next/')) continue; // the plain pages from public/ have no code
  const meta = `<meta http-equiv="Content-Security-Policy" content="${rules(html)}"/><meta name="referrer" content="no-referrer"/>`;
  if (!html.includes('<head>')) throw new Error(`${f}: no <head> to put the safety rules in`);
  writeFileSync(join(out, f), html.replace('<head>', `<head>${meta}`));
  pages++;
}
if (!pages) throw new Error('No pages found: run `next build` first.');

// ------------------------------------------------------------ the copy for no signal

if (!preview) {
  const keep = files.filter((f) => /\.(js|css|html|svg|png|woff2|webmanifest)$/.test(f) && f !== '/sw.js' && !/^\/(404|_not-found)/.test(f))
    .map((f) => (f === '/index.html' ? '/' : f)).sort();
  const version = sha(keep.map((f) => f + sha(readFileSync(join(out, f === '/' ? 'index.html' : f)), 'hex')).join('\n'), 'hex').slice(0, 12);
  const sw = readFileSync(join(root, 'scripts/sw.template.js'), 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(keep));
  writeFileSync(join(out, 'sw.js'), sw);
  console.log(`Safety rules in ${pages} pages. ${keep.length} files kept for opening with no signal.`);
}
