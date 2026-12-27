// npm run preview: shows the finished app from out/ on http://localhost:4173, with the same safety headers as a real host.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { networkInterfaces } from 'node:os';

const out = join(process.cwd(), process.argv[2] || 'out'), port = Number(process.env.PORT || 4173);
if (!existsSync(join(out, 'index.html'))) { console.error('Nothing to show yet. Run `npm run build` first.'); process.exit(1); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const headers = Object.fromEntries(readFileSync(join(process.cwd(), 'public/_headers'), 'utf8').split('\n')
  .filter((l) => /^\s+[\w-]+:/.test(l)).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]).filter(([k]) => k !== 'Strict-Transport-Security'));

createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (path.endsWith('/') || path.endsWith('\\')) path += 'index.html';
  const file = join(out, path);
  const found = file.startsWith(out) && existsSync(file) && statSync(file).isFile();
  res.writeHead(found ? 200 : 404, { ...headers, 'Content-Type': TYPES[extname(found ? file : '.html')] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(await readFile(found ? file : join(out, '404.html')));
}).listen(port, () => {
  console.log(`Giling: http://localhost:${port}`);
  for (const a of Object.values(networkInterfaces()).flat()) if (a?.family === 'IPv4' && !a.internal) console.log(`On the same Wi-Fi: http://${a.address}:${port}`);
});
