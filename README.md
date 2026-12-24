# Giling — rice mill app

One app for the phone and the computer. Under 1000 pixels wide it shows the phone design, wider it shows the web design. It records the day at a rice mill and works out stock and profit from it.

**Phase 1 (this version):** one company, its mills, daily use.

- Trucks at the gate, paddy purchases (weight, moisture, deduction, price), milling results, sales of rice, broken rice, bran and husk.
- Stock is added up from those records, never typed in. Opening stock and recounts go in Settings.
- Profit per kg, break-even and the "buy or wait" calculator, the 7-day and 8-week profit charts, the 30-day paddy price, best farmers by yield, machine service, rice quality, monthly tax estimate, drying weather (free forecast from Open-Meteo), alerts.
- Payments: what you still owe farmers and what buyers still owe you, whatever its age, with a "Lunas" (paid) button.
- History of every purchase, milling result and sale (7 days up to 90 days), downloadable as an Excel file.
- Receipts (nota) for a purchase or sale, sent on WhatsApp straight to the farmer's or buyer's number.
- Roles: owner, manager, gate clerk, operator, accountant, view only. The database itself enforces who sees and changes what.
- Sign up, sign in and "forgot password" by email.
- No signal: new records are kept on the phone and sent when signal comes back. The app also opens with no signal once it has been opened before.
- Indonesian and English.

Not in phase 1 yet: sensors, live dryer readings, prices from other regions, payments and trials. Those are phases 2 to 5 of the backend plan.

## How it is built (the lazy way)

- **Supabase** does almost all the backend work: logins, the Postgres database, the API (made automatically from the tables) and the access rules (row-level security). There is no server of our own to run.
- **One small web app** (plain JavaScript and [Vite](https://vite.dev)) for both phone and computer. It can be added to the phone's home screen like a normal app.
- The sums live in one file, `src/model.js`, with tests in `tests/model.test.js`.
- The database tables and rules are in `supabase/migrations/`.

```
src/model.js      all the sums (profit, stock, tax dates, alerts...)
src/app.js        the screens
src/db.js         loading and saving, and the no-signal outbox
src/demo.js       the sample company
src/i18n.js       every word on screen, Indonesian and English
supabase/         database tables, access rules and local settings
tests/            sums, database rules, and a browser test of every screen
```

## Run it on your laptop

You need [Node.js](https://nodejs.org) 20 or newer.

### Option A: with a free Supabase project (easiest)

1. Go to [supabase.com](https://supabase.com), sign up, and create a new project. Pick the **Southeast Asia (Singapore)** region. The free plan is enough.
2. In the project, open **SQL Editor**, paste everything from `supabase/migrations/20261223000000_phase1.sql`, and press **Run**. Then do the same with `supabase/migrations/20261224000000_speed_and_checks.sql`. Keep this order. (If you already ran the first file earlier, just run the second one.)
3. Open **Project Settings > API**. Copy the **Project URL** and the **anon public** key.
4. In this folder, copy `.env.example` to a new file called `.env` and paste the two values in.
5. In **Authentication > URL Configuration**, set **Site URL** to `http://localhost:5173`.
6. In a terminal, in this folder:

   ```
   npm install
   npm run dev
   ```

7. Open http://localhost:5173, press **Daftar** (sign up), confirm your email from the message Supabase sends, then sign in. Create your company, or press **Coba dengan contoh data** to try it with sample data first.

Keep **Confirm email** turned on in Supabase (it is on by default). People join a company by their confirmed email, so this is what stops someone signing up with another person's email.

### Option B: everything on your laptop, no account

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/) running.

```
npm install
npm run db:start        # starts a local Supabase and loads the tables
npx supabase status     # shows the API URL and the anon key
```

Put `VITE_SUPABASE_URL=http://127.0.0.1:54321` and the `ANON_KEY` from that output in `.env`, then `npm run dev`. Locally, sign-up needs no email confirmation, and "forgot password" emails land in a test inbox at http://127.0.0.1:54324.

### Use it on your phone

Run `npm run dev`; it prints a **Network** address such as `http://192.168.1.5:5173`. Open that on a phone on the same Wi-Fi. To put the app online for the mill, build it with `npm run build` and upload the `dist` folder to any static host (Netlify, Vercel, Cloudflare Pages all have free plans), then add that address as the Site URL in Supabase.

### Adding staff

In **Lainnya > Pengaturan > Tim**, the owner adds a person's email and role (and a mill, if they should only see one). That person signs up with the same email and sees the company straight away.

## Tests

```
npm test               # the sums, syncing, receipts and the Excel file (no database needed)
npm run test:db        # who can see and change what (needs npm run db:start)
npm run test:e2e       # clicks through every screen at phone and desktop sizes (needs db:start and npm run dev)
npm run test:offline   # opens the built app with no signal (needs npm run build && npm run preview)
```

The browser test covers 30 flows, including no signal, the gate clerk's limits, payments, history and the Excel download, the WhatsApp receipt, and the forgotten-password email. Set `LAN_URL` to the app's Wi-Fi address to also check saving over plain http. The Excel check uses Python's openpyxl if it is installed. The browser tests use Playwright. If it has no browser yet, run `npx playwright install chromium` once, or point `CHROME_PATH` at a Chrome or Chromium program.

## Numbers and rules worth knowing

- Profit per kg of rice = selling price + by-products − paddy price ÷ yield − milling cost. Prices and yield are 30-day weighted averages from your own records; milling cost and by-product value per kg are set per mill in Settings.
- Days are counted in Jakarta time.
- The phone keeps the last 90 days of records, plus every unpaid receipt. After the first load it only downloads what changed.
- Purchases, milling results and sales are never edited, only deleted and recorded again, so two phones can never overwrite each other. Every change is written to an audit log (`audit_log` table, visible in the Supabase dashboard).
- Tax: the owner or accountant types in the monthly PPh 25, 21 and 23 amounts. The app shows the next due date (pay by the 15th, report by the 20th of the following month) and VAT as Rp0, since rice and paddy are VAT-exempt. Check with a tax adviser.
- Farmer names and phone numbers are personal data under Indonesia's personal data law (UU PDP).
