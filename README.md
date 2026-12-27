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
- Sign up, sign in and "forgot password" by email, and 2-step login with an authenticator app.
- **Expenses:** diesel, electricity, wages, repairs, transport and other costs per mill. Once there are any in the last 30 days, profit uses the real milling cost per kg (expenses ÷ rice milled) instead of the number typed in Settings.
- **Farmer advances (kasbon):** cash lent to a farmer is taken off their next paddy purchase by itself (the amount can be changed when weighing), never more than they owe or the purchase is worth. Cash repayments too. The receipt shows what was kept back and what is still owed.
- **Buyer orders:** what a shop or Bulog ordered, by when, and how much is left to deliver. A sale to that buyer can be counted against the order. Late orders show as alerts.
- **Daily report:** one tap sends today's totals to WhatsApp: paddy in, rice out, sales, expenses, profit, stock and money owed.
- **Printed receipts:** on a small Bluetooth thermal printer (58 mm, ESC/POS), from Chrome on Android or a computer. Needs the app on https.
- **Keeping it honest (More > Oversight / "Pengawasan"):**
  - *Scale photo:* the clerk photographs the scale with each purchase. The owner can make it required per mill. A photo can never be swapped or removed from the app.
  - *Owner approval:* above a limit the owner sets, advances, expenses and paying a farmer wait for the owner's yes.
  - *Daily cash count:* type in the cash counted; the server works out what should be there. A shortfall is shown to the owner with who counted it.
  - *Warning signs:* yield well under the usual, a stock recount that comes up short, paddy bought well above the usual price, the same farmer and weight twice in a day, money records made at night, and one person deleting many records.
  - *Who changed what:* for the owner, every deletion, payment, approval and change of the last 30 days, with the person's name.
- **More mills:** the owner adds a mill from the home screen ("Tambah pabrik") or the side menu. A new mill can start with the first mill's machines, milling cost, prices and photo rule.
- **Permits & tax (More > "Izin & pajak", key L on the computer):**
  - *Permits:* each permit (NIB, SPPL or UKL-UPL, building approval, scale calibration, BPJS, safety checks, halal, food permit, land tax) with its number and end date. A list of the ones a rice mill usually needs that are not recorded yet. A warning 30 days before one ends; renewing it records the new one and hides the old.
  - *Tax help:* the 0.5% final income tax (PP 55/2022, changed by PP 20/2026) worked out from the sales the app records: for a person the first Rp500 million of the year are free; companies get the year limits; it warns above Rp4.8 billion a year. PPh 21, 23 and 25 are typed in. Due dates (the 15th, the yearly return on 31 March or 30 April). Rice and paddy are VAT-free (PP 49/2022). It is a helper sum, not official tax advice.
- A backup button for the owner: every record of the company in one Excel file.
- A privacy notice (`/privasi.html`), a one-page staff guide in Indonesian (`/panduan.html`), and a button to erase a farmer's or buyer's phone number and village when they ask.
- No signal: new records are kept on the phone and sent when signal comes back. The app also opens with no signal once it has been opened before.
- Indonesian and English.

Not in phase 1 yet: sensors, live dryer readings, prices from other regions, payments and trials. Those are phases 2 to 5 of the backend plan.

## How it is built (the lazy way)

- **Supabase** does almost all the backend work: logins, the Postgres database, the API (made automatically from the tables) and the access rules (row-level security). There is no server of our own to run.
- **One small web app** for both phone and computer, made with [Next.js](https://nextjs.org) and React, in TypeScript. It can be added to the phone's home screen like a normal app. `npm run build` turns it into plain files, so any web host can serve it.
- Every screen is its own React file in `src/components/`. The look (colours, sizes, cards) is in `src/app/giling.css`. Tailwind works too, for new things you add.
- The sums live in one file, `src/lib/model.ts`, with tests in `tests/model.test.js`.
- The database tables and rules are in `supabase/migrations/`.

```
src/app/                 the page itself, the look (giling.css) and the app's name and icon
src/components/
  Giling.tsx             start here: decides between sign-in, phone and computer
  phone/                 the phone screens: HomeScreen, MillScreen, MarginScreen, AlertsScreen, MoreScreen
  web/                   the computer screens: Overview, MillPage, MarginPage, AlertsPage, SettingsPage, SideMenu
  shared/                screens and parts both use: MoneyScreen, HistoryScreen, BooksScreen, WatchScreen, LegalScreen, charts, settings
  record/                adding a record: trucks, purchases, milling, sales, a new mill, a permit
  auth/                  sign in, sign up, the 6-digit code, starting a company
  ui/                    small building blocks: buttons, rows, forms, icons
src/lib/                 everything that is not a screen
  model.ts               all the sums (profit, stock, tax dates, alerts...)
  db.ts                  loading and saving with Supabase, and the no-signal outbox
  store.ts, actions.ts   what the app remembers while it is open, and what the buttons do
  i18n.ts                every word on screen, Indonesian and English
  demo.ts                the sample company
supabase/                database tables, access rules and local settings
tests/                   sums, database rules, attacks, and a browser test of every screen
AGENTS.md                notes for the next AI agent working on this app
```

To change a screen: run `npm run dev`, open the file with that screen's name, save, and the page changes by itself.

## Run it on your laptop

You need [Node.js](https://nodejs.org) 22.18 or newer (`node --version` shows yours).

### Just looking: the sample mill, no database

```
npm install
npm run demo
```

Open http://localhost:4174. It is the whole app with a sample mill, already signed in. What you record there stays in that browser only.

### Option A: with a free Supabase project (easiest)

1. Go to [supabase.com](https://supabase.com), sign up, and create a new project. Pick the **Southeast Asia (Singapore)** region. The free plan is enough.
2. In the project, open **SQL Editor**, paste everything from `supabase/migrations/20261223000000_phase1.sql`, and press **Run**. Then do the same with `20261224000000_speed_and_checks.sql`, then `20261224200000_security.sql`, then `20261224300000_two_step.sql`, then `20261224400000_expenses_advances_orders.sql`, then `20261224500000_tune_new_features.sql`, then `20261224600000_watch.sql`, then `20261224700000_permits_tax.sql`. Keep this order. The seventh one also makes the private photo store (a Storage bucket called `scale`), which every Supabase project has, the free one too. (If you ran some of them earlier, just run the ones after.)
3. Open **Project Settings > API**. Copy the **Project URL** and the **anon public** key.
4. In this folder, copy `.env.example` to a new file called `.env` and paste the two values in. (If you already have a `.env` from before, keep it: the old names that start with `VITE_` still work.)
5. In **Authentication > URL Configuration**, set **Site URL** to `http://localhost:5173`.
6. In a terminal, in this folder:

   ```
   npm install
   npm run dev
   ```

7. Open http://localhost:5173, press **Daftar** (sign up), confirm your email from the message Supabase sends, then sign in. Create your company, or press **Coba dengan contoh data** to try it with sample data first.

Then lock it down (two minutes, see **Keeping it safe** below).

### Option B: everything on your laptop, no account

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/) running.

```
npm install
npm run db:start        # starts a local Supabase and loads the tables
npx supabase status     # shows the API URL and the anon key
```

Put `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` and `NEXT_PUBLIC_SUPABASE_ANON_KEY=` with the `ANON_KEY` from that output in `.env`, then `npm run dev`. Sign-up confirmation and "forgot password" emails land in a test inbox at http://127.0.0.1:54324.

### Use it on your phone

Run `npm run dev`; it prints a **Network** address such as `http://192.168.1.5:5173`. Open that on a phone on the same Wi-Fi. To put the app online for the mill, build it with `npm run build` and upload the `out` folder to any static host (Netlify, Vercel, Cloudflare Pages all have free plans), then add that address as the Site URL in Supabase.

### Adding staff

In **Lainnya > Pengaturan > Tim**, the owner adds a person's email and role (and a mill, if they should only see one). That person signs up with the same email, confirms it from the email they get, and sees the company straight away.

## Keeping it safe

The database itself decides who sees and changes what, so even someone who takes the app apart cannot get around the rules. What the rules do:

- People with no login get nothing, not even the list of tables.
- Each company only ever sees its own data. Records can only point at the same company's farmers, buyers and trucks.
- Each role does only its job. The gate clerk records trucks and paddy for their own mill. The operator records milling and marks machines serviced. The accountant marks sales paid and edits tax. Only owners and managers delete records or record a payment to a farmer. Only owners change mills, prices and staff.
- Staff cannot backdate or future-date records. Owners and managers can enter older records.
- Nothing is ever deleted for good through the app, and records are never rewritten. Who wrote a record and when never changes. Every change goes into the audit log, which no app user can read or change.
- Only the first person, or an existing owner, can start a company. So a stranger who signs up gets nothing. To let anyone start a company (for example if you sell the app to other mills), run this once in the SQL Editor: `update app_settings set anyone_can_create_company = true;`
- Limits stop one account from filling the database: 5 companies per person, 50 mills per company, 200 staff per company, and size limits on every text.
- A person you remove from the team, or ban in **Authentication > Users**, loses access at once, and the company's copy on their phone is deleted the next time the app opens with signal. Signing out also deletes it.
- 2-step login: in **Pengaturan > Login 2 langkah**, anyone can add a 6-digit code from an authenticator app (Google Authenticator or similar). Once it is on, the database gives nothing to a login that has only the password. If someone loses their phone, remove their factor in **Authentication > Users** in the Supabase dashboard. Owners should turn it on.
- The owner can download a backup of everything in **Pengaturan > Cadangan data**. Do it every week and keep the file somewhere safe. The free Supabase plan has no backups you can restore.
- The built app tells the browser to run only its own code and to talk only to your Supabase and the weather service, and it refuses to run inside another website.

**Do these in the Supabase dashboard** (the files cannot set them for you; the menu names may move a little):

1. **Authentication > Sign In / Providers > Email**: keep **Confirm email** on. People join a company by their confirmed email, so this stops someone signing up with another person's email. Turn on **Secure password change**. Set **Minimum password length** to 8.
2. **Authentication > URL Configuration**: set **Site URL** to the app's real address once it is online, and remove `localhost` addresses from the redirect list.
3. Never put the **service_role** key (or any key marked secret) in `.env` or the app. Only the **anon public** key goes there.
4. **Authentication > Multi-Factor**: keep **TOTP (authenticator app)** on. It is on by default.
5. **Authentication > SMTP Settings**: connect your own email sender (for example Resend, which has a free plan). Supabase's built-in sender only sends a few emails an hour and is meant for testing, so staff could wait a long time for their confirmation email.
6. Edit `public/privasi.html` if your mill works differently from what it says.
7. Host the app on **https**. The `public/_headers` file (Netlify, Cloudflare Pages) and `vercel.json` (Vercel) add the safety headers by themselves.

## A preview on your phone

`npm run build:preview` makes `dist-preview/`, the app with the sample mill and no server. What you record there stays in that browser only. It is for looking around, not for real records.

## Tests

```
npm test               # the sums, syncing, receipts and the Excel file (no database needed)
npm run test:db        # who can see and change what, plus 37 attacks that must all fail (needs npm run db:start)
npm run test:e2e       # clicks through every screen at phone and desktop sizes (needs db:start and npm run dev)
npm run test:offline   # opens the built app with no signal (needs npm run build && npm run preview)
npm run test:demo      # opens the sample mill with no database (needs npm run demo running)
npm run test:attack-ui # plants scripts in every name and opens every screen; none may run (needs the app running)
```

All of these also run by themselves on GitHub after every push (`.github/workflows/tests.yml`). A green tick next to a commit means everything passed; a red cross means something broke, and the **Actions** tab shows what.

The browser test covers 39 flows, including the backup file, erasing personal details, 2-step login, expenses, advances, orders, the daily report and printing (with a pretend printer), including no signal, the gate clerk's limits, payments, history and the Excel download, the WhatsApp receipt, and the forgotten-password email. Set `LAN_URL` to the app's Wi-Fi address to also check saving over plain http. The Excel check uses Python's openpyxl if it is installed. The browser tests use Playwright. If it has no browser yet, run `npx playwright install chromium` once, or point `CHROME_PATH` at a Chrome or Chromium program.

## Numbers and rules worth knowing

- Profit per kg of rice = selling price + by-products − paddy price ÷ yield − milling cost. Prices and yield are 30-day weighted averages from your own records; milling cost and by-product value per kg are set per mill in Settings.
- Days are counted in Jakarta time.
- The phone keeps the last 90 days of records, plus every unpaid receipt. After the first load it only downloads what changed.
- Purchases, milling results and sales are never edited, only deleted and recorded again, so two phones can never overwrite each other. Every change is written to an audit log (`audit_log` table, visible in the Supabase dashboard).
- Tax: the owner or accountant types in the monthly PPh 25, 21 and 23 amounts. The app shows the next due date (pay by the 15th, report by the 20th of the following month) and VAT as Rp0, since rice and paddy are VAT-exempt. Check with a tax adviser.
- Farmer names and phone numbers are personal data under Indonesia's personal data law (UU PDP).
