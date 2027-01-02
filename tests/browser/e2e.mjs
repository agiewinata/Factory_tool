// Clicks through every page and flow in a real browser, at phone and computer sizes.
// Needs a database (npm run db:setup) and the app: SMTP_URL=smtp://127.0.0.1:5299 RATE_LIMITS=off npm run dev
// Run: npm run test:browser   (set CHROME_PATH if Playwright's own browser is not installed)
import { anyoneMayStart, runAll } from './helpers.mjs';
import recording from './1-recording.mjs';
import money from './2-money.mjs';
import oversight from './3-oversight.mjs';
import computer from './4-computer.mjs';
import mills from './5-mills.mjs';
import work from './6-work.mjs';
import pages from './7-pages.mjs';
import login from './8-login.mjs';

await anyoneMayStart(true);
await runAll([recording, money, oversight, computer, mills, work, pages, login, () => anyoneMayStart(false)]);
