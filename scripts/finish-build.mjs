// Runs after `next build` (npm run build). It does two things:
// 1. Safety rules (Content-Security-Policy) in every page: the browser may only run the app's own code and talk only to
//    the app's own server and the weather service. So even if someone slipped a script into a farmer's name, it would not
//    run or reach another site.
// 2. public/sw.js, with the list of pages and files a phone keeps, so every page opens with no signal.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd(), build = join(root, process.argv[2] || '.next');
const sha = (text, as) => createHash('sha256').update(text).digest(as);
const filesIn = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name).slice(folder.length).replaceAll('\\', '/'));

// ------------------------------------------------------------ safety rules

/** The page's own small start-up scripts, allowed by their fingerprint, so no other script written into the page can run. */
const fingerprints = (html) => [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${sha(m[1], 'base64')}'`);
const rules = (html) => [
  "default-src 'self'",
  ["script-src 'self'", ...new Set(fingerprints(html))].join(' '),
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'", // the screens set widths and delays on single elements
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https://api.open-meteo.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

const html = join(build, 'server/app');
const pages = filesIn(html).filter((f) => f.endsWith('.html'));
if (!pages.length) throw new Error('No pages found: run `next build` first.');
for (const page of pages) {
  const text = readFileSync(join(html, page), 'utf8');
  if (!text.includes('<head>')) throw new Error(`${page}: no <head> to put the safety rules in`);
  if (text.includes('http-equiv="Content-Security-Policy"')) continue; // done already
  writeFileSync(join(html, page), text.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${rules(text)}"/>`));
}

// ------------------------------------------------------------ the copy for no signal

/** /settings/team.html is the page /settings/team */
const address = (page) => page.replace(/\.html$/, '').replace(/^\/index$/, '/');
const list = [
  ...pages.filter((page) => !page.startsWith('/_')).map((page) => ({ path: address(page), file: join(html, page) })),
  ...filesIn(join(build, 'static')).filter((f) => /\.(js|css|woff2)$/.test(f)).map((f) => ({ path: `/_next/static${f}`, file: join(build, 'static', f) })),
  ...filesIn(join(root, 'public')).filter((f) => f !== '/sw.js').map((f) => ({ path: f, file: join(root, 'public', f) })),
];
const version = sha(list.map(({ path, file }) => path + sha(readFileSync(file), 'hex')).sort().join('\n'), 'hex').slice(0, 12);
const only = (wanted) => JSON.stringify(list.map((x) => x.path).filter(wanted).sort());
const isPage = (path) => existsSync(join(html, path === '/' ? 'index.html' : `${path}.html`));
writeFileSync(join(root, 'public/sw.js'), readFileSync(join(root, 'scripts/sw.template.js'), 'utf8')
  .replace('__VERSION__', version).replace('__PAGES__', only(isPage)).replace('__FILES__', only((path) => !isPage(path))));
console.log(`Safety rules in ${pages.length} pages. ${list.length} pages and files kept for opening with no signal.`);
