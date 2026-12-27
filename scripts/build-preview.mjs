// npm run build:preview: makes dist-preview/, the app running on its own with the sample mill in preview/preview-data.json,
// with no server behind it. It opens from any folder, so it can be shown as a page of its own.
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const OUT = 'dist-preview';
const run = (file, ...args) => {
  const r = spawnSync(process.execPath, [file, ...args], { stdio: 'inherit', env: { ...process.env, GILING_PREVIEW: '1' } });
  if (r.status) process.exit(r.status);
};

rmSync(OUT, { recursive: true, force: true });
run('node_modules/next/dist/bin/next', 'build'); // next.config.ts sends it to dist-preview/ and sets the preview values

// The viewer takes the font from Google Fonts and shows the note below when someone searches for the page.
const about = 'A working preview of Giling, a rice mill app for phone and computer, filled with a sample mill. Record paddy purchases, milling and sales, see stock and profit, approve big payments, count the cash, check warning signs, add mills, track permits and see the tax due. Black text on white, in Indonesian and English.';
const extra = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@100..900&amp;display=swap"/>'
  + "<style>*:not(code):not(pre):not(kbd){font-family:'Geist','Geist Variable',system-ui,-apple-system,sans-serif!important}</style>"
  + `<meta name="claude:search" content="${about}"/>`;
const page = `${OUT}/index.html`;
writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', `${extra}</head>`));
copyFileSync('preview/preview-data.json', `${OUT}/preview-data.json`);
run('scripts/finish-build.mjs', OUT, 'preview');
console.log(`The preview is in ${OUT}/.`);
