# Notes for the next AI agent

Read this first. It says what Giling is, how it is built, the rules that must keep holding, how to run and test it, what has been done, and what is left. `README.md` is the owner's guide; this file is yours.

## 1. What this is

**Giling** is a rice mill management app for a family-owned rice milling business in Indonesia. It is one web app for phone and computer: under 1000 px wide it shows the phone design, wider the web (desktop) design. `#phone` / `#web` in the URL force one.

It records the day at a mill (trucks at the gate, paddy bought, milling results, sales of rice / broken rice / bran / husk, stock counts, machine service) and works out stock, profit per kg, break-even, a buy-or-wait calculator, charts, farmer ranking by yield, tax due dates, drying weather and alerts. It also tracks money owed (unpaid purchases and sales of any age), shows a 7 to 90 day history with an Excel download, and sends receipts on WhatsApp.

It also has:
- A backup button for the owner: every record of the company, hidden ones too, one sheet per table, in one .xlsx file.
- 2-step login: TOTP from an authenticator app, for anyone, recommended for owners.
- A privacy notice and an Indonesian staff guide, as static pages.
- A button to erase a farmer's or buyer's phone number and village (UU PDP).
- Expenses, farmer advances (kasbon), buyer orders (screen "Pengeluaran, kasbon & pesanan", view `books`), a daily WhatsApp report, and printing receipts on a Bluetooth thermal printer.
- Oversight against cheating (screen "Pengawasan", view `watch`, key P): scale photos, owner approval above a limit, daily cash counts, warning signs, and the owner's list of who changed what.
- More mills: an owner-only "Tambah pabrik" button on the phone home screen and the web side menu (`millSheet`, form `newmill`); the new mill can copy the first mill's costs, prices, photo rule and machines.
- Permits and tax help (screen "Izin & pajak", view `legal`, key L): permits with end dates and renewals, and the 0.5% final income tax worked out from recorded sales (`M.taxPlan`).

**Phase 1 is built:** one company, its mills, daily use. Phases 2 to 5 of the backend plan are not built yet: sensors, live dryer readings, prices from other regions, billing and trials.

**Design (approved by the owner, do not change without asking):** black text on white. Colour is used only for profit (positive), loss (negative) and warnings. Mills are swipe cards on the phone home screen. The original prototype was `rice-mill-app/index.html` in the project's shared files. The CSS in `src/app/giling.css` comes from it.

**What the owner wants from you:**
- Plain, simple language when you explain things. No jargon.
- "The most lazy way possible": the simplest thing that works. Reuse Supabase features rather than writing a server.
- "No bugs": test everything, in a real browser, at phone and desktop sizes, before you push.
- Screens are in Indonesian first, with English as well.

## 2. How it is built

- **Backend: Supabase only.** It provides Postgres, Auth (email and password), the automatic REST API (PostgREST) and row-level security. There is no server, no Edge Functions and no custom API of our own. All business rules that must hold are inside Postgres: policies, triggers and functions.
- **Frontend:** Next.js 16 (App Router, Turbopack) with React 19 and TypeScript, moved from plain JavaScript and Vite on Dec 27, 2026 because the owner asked for React and a framework they know. `output: 'export'`: the build is plain files in `out/`, there is still no server of our own. The whole app is one page that runs in the browser only (`Start.tsx` loads `Giling.tsx` with `ssr: false`), because it reads what the phone saved.
- **Look:** the approved design is plain CSS in `src/app/giling.css`, with the same class names as before. Tailwind 4 is there for new work, without its reset (preflight), and in a lower layer, so `giling.css` always wins.
- **Libraries:** `@supabase/supabase-js`, `@fontsource-variable/geist` (fonts bundled, no Google Fonts), `fflate` (to zip .xlsx files), `next`, `react`, `react-dom`. TypeScript stays on 6 until Next.js supports 7.
- **Planned but changed on purpose:**
  - Email login instead of phone OTP, because SMS needs a paid provider.
  - A small localStorage outbox instead of PowerSync.
  - No Hono API.
  - The backend plan itself is a Claude Doc in the owner's project, called the "backend plan".

### File map

```
src/app/layout.tsx, page.tsx    the one page; manifest.ts (name, icons for installing); not-found.tsx
src/app/giling.css              the approved design; fonts.css bundled Geist; globals.css joins them with Tailwind
src/components/Start.tsx        first thing that runs: refuses to run inside a frame, registers sw.js, loads the app
src/components/Giling.tsx       the root: #A (sign-in, code, setup), #P (phone), #W (web), #toast, photo viewer, pop-up sheet
src/components/phone/, web/     one file per screen of that size (PhoneApp and WebApp choose which shows)
src/components/shared/          screens and parts both sizes use; settings/ holds the settings blocks
src/components/record/          the add-record steps ("sheet"): FlowSheet runs them, one file per step
src/components/auth/, ui/       sign-in screens; small building blocks (Icon, Row, Form, motion for the animations)
src/lib/store.ts                all app state (S) in one object; useApp() in a component gives { S, V, t, ... }
src/lib/view.ts                 makeView: everything the screens show, worked out once per change
src/lib/actions.ts, saves.ts    what buttons and forms do (start, refresh, sign out, pay, approve, save...)
src/lib/flow.ts                 the add-record steps: which step comes next, checks, and the record that is saved
src/lib/model.ts                every sum, pure functions, no DOM. Roles table CAN lives here (UI only)
src/lib/db.ts                   Supabase client, loading (full + delta), the offline outbox, cache in localStorage
src/lib/sync.ts                 uuid(), isRetryable(), mergeRows(), newestChange()
src/lib/demo.ts                 "Coba dengan contoh data": builds a sample company (seeded random, mulberry32)
src/lib/i18n.ts                 every word on screen, id and en. Add new keys to BOTH languages
src/lib/receipt.ts              WhatsApp receipt text and wa.me link (Indonesian numbers 08.. become 628..); shows advance kept back
src/lib/report.ts               daily report text (reportText) and ESC/POS printer bytes (escposBytes, 32 letters a line, ASCII only)
src/lib/printer.ts              Web Bluetooth: picks the printer once, finds a writable characteristic, sends 20-byte pieces
src/lib/xlsx.ts                 minimal .xlsx writer, makeXlsx (one sheet) and makeWorkbook (several); inline strings, so no formula injection
src/lib/files.ts, weather.ts, format.ts, offline.ts   downloads and photos; drying weather; numbers and dates; registering sw.js
src/lib/preview.ts              preview mode only: seeds the sample mill and a signed-in owner, and does the server's work in the browser
src/lib/types.ts                the shape of every record
next.config.ts                  static export, the two Supabase values from .env, the preview settings
scripts/finish-build.mjs        after `next build`: puts the Content-Security-Policy in every page and writes out/sw.js
scripts/sw.template.js          the offline copy (service worker); finish-build.mjs fills in the list of files
scripts/serve.mjs               `npm run preview`: serves out/ on :4173 with most headers from public/_headers (not the frame ones, so the tests reach the app's own refusal)
scripts/build-preview.mjs       `npm run build:preview` (section 6b)
preview/                        preview-data.json, the sample mill as a phone saves it (made by scripts/preview-data.mjs)
public/privasi.html             privacy notice (UU PDP), id + en; panduan.html one-page staff guide (id); both use pages.css
public/_headers                 safety headers for Netlify / Cloudflare Pages; vercel.json same for Vercel
.github/workflows/tests.yml     runs every test on GitHub on each push
supabase/migrations/            the database, in order (see section 3)
supabase/config.jsonc           local Supabase settings (email confirmation on, 8-char passwords)
tests/                          see section 6
```

### How the screens work

- **One store.** `S` in `store.ts` is changed only through the store's own functions, and every component reads it with `useApp()` (or `useBase()` before there is data). `V` is `makeView(S)`: mills with their sums, alerts, what this person may do. Don't work the same thing out again inside a component.
- **Forms keep their own text.** Inputs in the settings, expenses, advances, orders and permit forms are uncontrolled (`defaultValue`, read with FormData by `SaveForm`), so a refresh in the background never wipes what someone is typing. `SaveForm` also ignores a second tap while the first is saving.
- **The tests find things by `data-...` attributes and ids** (`data-tab`, `data-flow`, `data-save`, `form[data-form=...]`, `#p-home`, `#wm`). Keep them when you change a screen.
- **No inline `<style>` or `style` strings:** the safety rules allow `style={{...}}` on an element, nothing else.
- `window.gilingDb` exists only under `npm run dev`, for the browser test.

## 3. Database

Migrations, which **must run in this order**. The owner pastes them into the Supabase SQL Editor by hand:

1. `20261223000000_phase1.sql`
   - Enum `role_t`.
   - Tables: organizations, mills, memberships, farmers, buyers, gate_visits, paddy_purchases (net_kg and total_rp are generated), milling_runs, sales, stock_adjustments, machines, tax_settings, audit_log.
   - Helper functions: `my_email()`, `has_org_role`, `has_mill_role`, `can_see_mill`, `is_org_owner`.
   - Triggers: `stamp` (forces created_by), `audit` (writes the audit log), `locked` (purchases, runs, sales and adjustments can only be hidden or marked paid).
   - RLS policies, the view `mill_stock` (security_invoker), and the RPC `create_org`.
2. `20261224000000_speed_and_checks.sql`
   - Faster policies using the set functions `my_org_ids(roles)` and `my_mill_ids(roles)`, in the form `mill_id in (select ...)`.
   - An `updated_at` column with the `z_touch` trigger on gate_visits, paddy_purchases, milling_runs and sales, used for delta sync.
   - The `links` trigger (`check_links`): a record may only point at a farmer, buyer or truck of the same company or mill.
3. `20261224200000_security.sql`: the hardening (section 4).
4. `20261224300000_two_step.sql`: `my_email()` also returns null when the person has a verified 2-step factor (`auth.mfa_factors`) but the token is not `aal2`. So with 2-step login on, a password alone reads and writes nothing.
5. `20261224400000_expenses_advances_orders.sql`:
   - Tables `expenses` (mill, kind, amount_rp, spent_on), `advances` (org, farmer, optional mill, kind give/repay, amount_rp, given_on) and `orders` (mill, buyer, item, kg, optional price and due_on, closed_at).
   - New columns: `paddy_purchases.advance_rp` (the part of a purchase kept back to pay off the farmer's advance) and `sales.order_id`.
   - Triggers:
     - `cap_advance` lowers advance_rp to what is still owed, so a purchase is never refused or lost.
     - `repay` refuses a cash repayment bigger than what is owed.
     - `unadvance` refuses hiding an advance that was already partly paid back.
     - `check_links` (replaced) also checks orders: same mill, buyer and item.
     - `guard_update` and `guard_insert` (replaced) cover the new tables and the spent_on and given_on dates.
   - Views `advance_balance` (what each farmer still owes, across all mills) and `order_status` (kg delivered per order). Both run as the owner, with `security_barrier`, and filter themselves with my_org_ids or my_mill_ids. This lets a gate clerk see the whole advance, and the operator see delivery progress, without reading sales.
   - `advance_left()` is internal only: no EXECUTE for app users.
6. `20261224500000_tune_new_features.sql`:
   - `advance_balance` adds up in one pass (CTEs) instead of once per farmer: 0.5 s down to 7 ms for 300 farmers and 20,000 purchases. Index `buys_advance_taken` (farmer_id include advance_rp, where advance_rp > 0) replaces the old partial one; index `advances_farmer`.
   - `updated_at` + `z_touch` + (mill_id or org_id, updated_at) index on expenses, advances and orders, for delta sync.
   - `limit_rows` (replaced) adds daily caps: 300 expenses per mill and 500 advances per company in any 24 hours, from the app only. It is SECURITY DEFINER, so it reads `current_setting('role') = 'authenticated'`: **`from_app()` is always false inside a SECURITY DEFINER function** (current_user is the owner there). The caps count by `updated_at`, which the server sets, so backdating created_at does not get past them.
   - `order_dates`: due_on from 60 days ago to 2 years ahead (insert, app only).
   - `drop_gone_order` (trigger `gone_order` on sales, runs before `links`): a sale for a hidden order of the same mill keeps the sale and sets order_id to null, so an offline sale is never lost. A rival's order is still refused by check_links.
   - `guard_update` (replaced): orders may also move updated_at; a closed order cannot be reopened.
   - `check_unadvance` (replaced) takes the same advisory lock as `cap_advance` and `check_repay` (`'advance:' || farmer_id`), so hiding an advance and taking it off a purchase cannot race.
7. `20261224600000_watch.sql` (oversight):
   - Columns: `organizations.approve_over_rp` (null = off), `mills.need_photo`, `paddy_purchases.photo / paid_at / pay_ok_at / pay_ok_by`, `sales.paid_at`, `advances` and `expenses` `.approved_at / approved_by` (old rows filled in with created_at; the locked and money triggers are paused just for that fill-in), `audit_log.org_id` (filled in for old rows; index `audit_org_at`).
   - `money_stamp` (trigger `money` on purchases, sales, advances, expenses; SECURITY DEFINER, so it reads `current_setting('role')`, never `from_app()`): sets paid_at; sets approved_at/by (null = waits for the owner when amount > limit and the person is not the owner; repayments never wait); only the owner may approve, only once, never on a hidden row; a non-owner marking a purchase paid above the limit needs pay_ok_at first (error 42501, hint `needs_ok`). `only_hide_or_pay` (replaced) skips these server-set columns.
   - Waiting advances do not count: `advance_left`, `advance_balance`, so `cap_advance` and `check_repay` too. `check_unadvance` skips waiting ones. `lock_farmer` takes the farmer lock on approval.
   - `cash_counts` table (read/add: owner, manager, accountant; hide: owner only; never rewritten). Trigger `expected` (`cash_expected`) forces created_at = now() and works out `expected_rp` and `parts` from the previous count: + paid sales (paid_at) + cash repayments − paid purchases (total − advance) − approved expenses − approved advances given at that mill. The first count has expected null. 50 per mill per 24 h.
   - Storage bucket `scale` (private, 400 KB, image/jpeg only). Path `<mill_id>/<purchase_id>.jpg`, checked by `scale_mill(name)` (needed by policies, so authenticated may EXECUTE it). Policies: insert for owner, manager, clerk of that mill; select for owner, manager, clerk, accountant, viewer. No update or delete policies, so a photo cannot be replaced, moved or removed from the app. `check_photo` (trigger `photo`): a purchase's photo must be its own path and already uploaded; `need_photo` mills refuse purchases from the app without one (hint `need_photo`).
   - Views (owner-run, `security_barrier`, filter themselves): `activity` (owner only; whitelisted `fields` and the list of `changed` columns, never phone, village or note values) and `org_people` (user id and email of staff, for owner, manager, accountant).
   - `guard_update` (replaced): cash counts hidden only by the owner; mills.need_photo only by the owner.

8. `20261224700000_permits_tax.sql` (permits and tax help):
   - `tax_settings` gets `entity` (person, pt_one, koperasi, cv, firma, pt), `regime` (final05 or normal; default final05), `registered_on`, `prior_year` and `prior_turnover_rp` (sales of this year before the app). CHECKs are NOT VALID.
   - Table `permits` (org, optional mill, kind, name ≤80, number ≤60, issued_on, expires_on ≥ issued_on, note ≤200, updated_at). Read: owner, manager, accountant, viewer (a mill's permit only for those who see that mill). Add and hide: owner, manager. Never edited (`locked`); `check_permit` (trigger `links`) refuses another company's mill and sets created_at to the server's time from the app. 300 open permits per company (`limit_rows`).
   - View `monthly_turnover` (owner-run, `security_barrier`): sales per Jakarta month, this year and last, `total_rp` and `other_rp` (bran and husk), only for mills whose sales the person may read. Index `sales_mill_created`.

**Rule:** never edit a migration that has already been released, because the owner has run it. Add a new, dated file and tell the owner to run it. Use `NOT VALID` for new CHECK constraints, so old rows don't block the migration.

**Key ideas:**
- People belong to a company by **confirmed email** (`memberships.email`, lower case). `mill_id` null means all mills. Owners always have a null mill_id.
- `my_email()` returns the email only if it is confirmed, not deleted and not banned. Every access rule goes through it.
- Records are never edited and never deleted for good. A mistake is hidden (`deleted_at`) and recorded again. So two phones can never overwrite each other.
- Stock is never typed in. It is the sum of the moves, plus stock_adjustments for opening stock and recounts.
- Money is whole rupiah, weight is kg, and times are stored in UTC.

### Who may do what (enforced in the database; `CAN` in model.ts only hides buttons)

| | owner | manager | clerk | operator | accountant | viewer |
|---|---|---|---|---|---|---|
| read purchases and gate | ✓ | ✓ | ✓ (own mill) | | ✓ | ✓ |
| add truck or purchase | ✓ | ✓ | ✓ | | | |
| read or add milling results | ✓ | ✓ | | ✓ | read | read |
| read sales and buyers | ✓ | ✓ | | | ✓ | ✓ |
| add sale | ✓ | ✓ | | | | |
| mark purchase paid | ✓ | ✓ | | | | |
| mark sale paid | ✓ | ✓ | | | ✓ | |
| hide money or stock records | ✓ | ✓ | | | | |
| hide or close a truck | ✓ | ✓ | ✓ | | | |
| mark machine serviced | ✓ | ✓ | | ✓ (only last_service_on) | | |
| edit machines, mills, prices | ✓ | machines | | | | |
| tax amounts | ✓ | read | | | ✓ | read |
| expenses | ✓ (hide) | ✓ (hide) | | | add, read | read |
| advances (kasbon) | ✓ | ✓ | read, take off a purchase | | read | read |
| orders | ✓ | ✓ | | read | read | read |
| approve advances, expenses, payments above the limit | ✓ | | | | | |
| set the approval limit and the photo rule | ✓ | | | | | |
| count cash, read cash counts | ✓ | ✓ | | | ✓ | |
| hide a cash count | ✓ | | | | | |
| send a scale photo | ✓ | ✓ | ✓ (own mill) | | | |
| see scale photos | ✓ | ✓ | ✓ (own mill) | | ✓ | ✓ |
| warning signs (screen) | ✓ | ✓ | | | | |
| who changed what (`activity`) | ✓ | | | | | |
| staff names (`org_people`) | ✓ | ✓ | | | ✓ | |
| team (memberships) | ✓ | | | | | |
| permits: read | ✓ | ✓ | | | ✓ | ✓ |
| permits: add, renew, hide | ✓ | ✓ | | | | |
| tax details (kind of business, 0.5% or normal) | ✓ | read | | | ✓ | read |
| sales per month (`monthly_turnover`) | ✓ | ✓ | | | ✓ | ✓ |

## 4. Security model: invariants that must keep holding

`tests/attack.test.js` attacks every point below, and each attack must fail. If you add a table, column or role, extend the attacks.

- **No login (anon role):** has no privileges on any table, view, sequence or function. Even the API's table list is empty for anon.
- **Signed-in people (authenticated role):**
  - Have no TRUNCATE, TRIGGER, REFERENCES or DELETE. The one exception is DELETE on memberships, so owners can remove staff.
  - Have no access to `audit_log` or `app_settings`.
  - Have no INSERT on organizations or tax_settings, which are made only through `create_org()`.
  - Can EXECUTE only these functions: create_org, my_email, has_org_role, has_mill_role, can_see_mill, is_org_owner, my_org_ids, my_mill_ids, from_app. They are needed by the policies.
- **`guard_update` trigger (all tables):**
  - id, org_id, mill_id, created_by and created_at never change.
  - From the app (`current_user = 'authenticated'`), on gate visits only done_at and deleted_at may change.
  - On machines, people who are not owners or managers may change only last_service_on.
  - On purchases, runs, sales and adjustments, only owners and managers may set deleted_at.
  - The SQL editor and the service role skip the role checks.
- **`guard_insert` trigger:**
  - No created_at or arrived_at more than 10 minutes in the future.
  - Only owners and managers may enter old records, up to 400 days back. Everyone else must record now. A gate visit may be up to 14 days old, because of offline phones.
  - `paid: true` on a new record needs the right to pay.
- **Limits:**
  - Text: village 80, phone 30, note 200 and email 254 characters. Names may not contain control characters or text-direction characters.
  - Counts (`limit_rows`, with advisory locks): 50 mills per company, 200 memberships per company, 100 machines per mill, 500 open orders per mill, 300 open permits per company, 5 owned companies per person. Per 24 hours: 300 expenses per mill, 500 advances per company, 50 cash counts per mill.
- **Oversight:** approvals, paid and approval times, expected cash and photos are decided by the server only (section 3, migration 7). The app's warning signs are worked out in `model.signals()` from what the person may already read; they are hints, never proof.
- **Starting a company:** `create_org` works only if `app_settings.anyone_can_create_company` is true, or there are no companies yet, or the caller already owns one. Otherwise it raises P0001 with `hint = 'no_new_company'`, which the app shows as `t('noNewOrg')`. The default is false.
- **Auth:**
  - Email confirmation must stay ON. Otherwise anyone could sign up with an invited staff email and take the invite.
  - Minimum password length is 8.
  - Secure password change is on.
  - Locally these are set in `supabase/config.jsonc`. In the cloud, the owner sets them in the dashboard (README "Keeping it safe").
- **2-step login (TOTP):**
  - The `20261224300000_two_step.sql` migration enforces it in the database (see section 3).
  - In the app, `onSession` (actions.ts) checks `mfa.getAuthenticatorAssuranceLevel()`. When the next level is aal2 and the current one isn't, `S.needCode` is set and `CodeScreen` shows before anything else, even the copy saved on the phone.
  - The settings block is `shared/settings/TwoStep.tsx`, with the `data-mfa*` buttons and the form `mfaon`; the sign-in code screen is `auth/CodeScreen.tsx`, form `mfa`.
  - Locally, TOTP is turned on in `config.jsonc` under auth.mfa.totp. The tests compute codes with `tests/totp.js`.
- **Frontend:**
  - React writes every value from the database as text, never as HTML. Never use `dangerouslySetInnerHTML`. `tests/attack-ui.mjs` plants script payloads in every name and opens every screen. Run it after any UI change.
  - The built app has a CSP meta tag, added by `scripts/finish-build.mjs` (script-src 'self' plus the fingerprints of the page's own small start-up scripts; connect-src self + Supabase + api.open-meteo.com; style-src-attr 'unsafe-inline' because the screens set inline widths and animation delays).
  - It refuses to run inside a frame.
  - Sign-out deletes `giling:data:*` and `giling:me` before signing out, and also signs out locally when there is no signal.
  - `forgetOtherOrgs` deletes the saved copies of companies the person no longer belongs to.
- **Secrets:**
  - Only the anon key goes in `.env`, and `.env` is gitignored.
  - Never commit the service_role key.
  - The tests read keys from `npx supabase status` at run time.

## 5. Sync, offline and speed: don't regress these

- **Outbox** (`db.queue`, `db.flush`):
  - Each new record gets a device-made uuid (`sync.uuid`, which falls back when `crypto.randomUUID` is missing on plain-http LAN pages).
  - It is stored in localStorage, tagged with the user's email, and sent with `upsert(..., { onConflict: 'id', ignoreDuplicates: true })`, so sending it twice saves it once.
  - `isRetryable(e)`: status 401, 408, 429, 5xx, PGRST30x or no status means try again later. Any 5-character SQLSTATE code means the server said no, and the record leaves the outbox with a toast.
  - The db.ts wrappers attach the HTTP `status` to errors. Keep that, or every refusal shows as "needs signal".
- **Expenses, advances and orders**: a full load takes expenses of the last 90 days, every advance, and open orders plus those of the last 90 days. After that, `small()` in loadOrg fetches only rows changed since the newest updated_at (minus 60 s), like the big tables. `advance_balance` is read on every load (a purchase at a mill this person cannot see changes it, and it is one row per farmer). `order_status` is read again only when orders or sales really changed: `sync.anyNew()` ignores rows that come back unchanged in the 60 s overlap. They go through the outbox like other records. `M.advanceLeft` and `M.orderRows` add what is still waiting on the phone.
- **Oversight data:** loadOrg also takes `cash` (cash counts, delta by updated_at), `adj` (stock adjustments of 90 days, for the recount sign), `people` (org_people) and `activity` (owners only: changes, not inserts, of 30 days; after the first load only ids above the newest). Scale photos ride on the purchase's outbox item (`photo: { path, data }`, a data: URL under 350 KB from `shrinkPhoto`); `flush` uploads the photo first (an "already exists" answer counts as sent), marks `photoSent`, then sends the purchase. `db.photoUrl` downloads with the person's own login into a blob URL (note: db.ts has a `const URL` for the Supabase address, so use `globalThis.URL`). `dataBlob` turns the data: URL back into a file without fetch, which the CSP would block.
- **Permits and tax:** loadOrg takes `permits` with `small()` (delta by updated_at) and `turnover` (monthly_turnover) again only when sales changed. `M.taxMonth(settings, now, turnover, pendingSales)` returns the month being paid (up to the 15th last month's), items `final` or `pph25`, plus `pph21`, `pph23`, `ppn`, a `plan` from `M.taxPlan` and `yearly` from `M.yearlyReturn`. The rule's numbers live in `M.TAX` (0.5%, Rp500 juta free for a person, Rp4.8 miliar cap, CV/firma/PT registered from 22 April 2026 cannot use it, years per kind from PP 55/2022). If the law changes, change `M.TAX` and the words in i18n (`taxWhy`, `taxPerson`). `M.permitRows` is memoised; alerts warn 30 days before a permit ends (bad within 7). Preview: `preview.js` rebuilds `turnover` from the sample's sales after moving the dates.
- **Memo:** `M.advanceLeft`, `M.orderRows`, `M.expenseSummary`, `M.approvals`, `M.cashRows` and `M.signals` remember their result per data object (WeakMap `MEMO`), and the view (`view.ts`, kept by `store.ts`) per data copy, person, language and minute. A new data object (every `withPending`) works them out again. Never mutate what they return.
- **Real milling cost:** `millTerms` uses expenses ÷ rice kg over 30 days as `proc` when there are both (`procReal: true`), otherwise the mill's setting.
- **Loading** (`db.loadOrg`):
  - A full load keeps the last 90 days (`KEEP_DAYS`), plus every unpaid purchase and sale of any age (`owedBuys`, `owedSales`).
  - After that, a delta load fetches only rows with `updated_at >= newest - 60 s`, merged with `mergeRows`.
  - A full reload happens every 15 minutes (`FULL_EVERY`).
  - The data is cached in `giling:data:<orgId>`, so the app opens with no signal.
- **Speed tricks:**
  - Jakarta is treated as a fixed UTC+7 in `dayKey`. Intl date formatting per row made the app take more than 2 minutes to open.
  - Daily buckets and WeakMap caches per data object are used in model.ts.
  - `makeView` runs once per change (store.ts keeps the last one), and `refresh` in actions.ts skips redrawing when nothing changed (`shownSig`).
  - The set-returning functions in the policies took a 10,800-row read from 19 s to 0.17 s.
- **Nothing typed is lost on a refresh:** forms are uncontrolled (section 2, "How the screens work"), so the screen can update around them.
- **First download:** all code is about 325 KB zipped (it was about 141 KB before React and Next.js). After the first open it comes from the copy on the phone.

## 6. Running and testing

Locally you need Node.js 22.18 or newer (supabase-js needs its built-in WebSocket, and the quick tests load the .ts files directly) and Docker running. In this cloud container, Docker is started by hand with `setsid nohup dockerd > /tmp/dockerd.log 2>&1 < /dev/null &`, and image pulls need `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`.

```
npm install
npm run db:start          # local Supabase without studio/storage/realtime; Mailpit on :54324
npx supabase status       # API URL, anon key, service key
# .env: NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 and NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key> (the old VITE_ names still work)
npm run dev               # :5173      |  npm run build && npm run preview  # out/ on :4173 (with CSP)
npm run types             # TypeScript check
```

Every test must pass before you push:

| command | what it covers | last result |
|---|---|---|
| `npm test` | the sums, sync helpers, receipts, xlsx, the backup file, and expenses, advances, orders, the daily report and printer bytes (tests/money.test.js) | 49 pass (also tests/watch.test.js and tests/legal.test.js: the 0.5% tax, company year limits, the Rp4.8 miliar warning, the yearly return, permit states) |
| `npm run test:db` | 13 access-rule tests + 37 attacks (also approvals, payments above the limit, faked paid times, cash counts, scale photos in Storage, the change history and staff names; permits, tax details and sales per month) (tests/attack.test.js, including password-only login with 2-step on, the new tables, 10 phones taking an advance at once, repayments at once, hiding an advance while it is taken off, floods, order dates, a sale for a removed order, faked change times) | 54 pass |
| `CHROME_PATH=... LAN_URL=http://<lan-ip>:5173/ npm run test:e2e` | 48 real-browser flows (also adding a mill that copies the first one's machines, a permit ending soon in the alerts and renewing it, the 0.5% tax from sales, the approval limit, a required scale photo taken and sent, opening it, clearing a payment, a short cash count and its warning, the change list, a delta refresh of expenses, advances and orders, expenses, advances on a purchase and cash repayment, orders counted by a sale, the daily report link, printing to a pretend Bluetooth printer) at 390/360/1440 px: sign-up with email confirm via Mailpit, every record flow, no signal, payments, history + Excel, WhatsApp receipt, backup file, erasing personal details, privacy and guide pages, 2-step login on and off, clerk limits, sample company, stranger cannot start a company, password reset, sign-out wipe, plain-http LAN save | 48 pass, no script errors |
| `APP_URL=http://localhost:4173/ npm run test:offline` | built app opens with no signal; no CSP violations | pass |
| `npm run test:demo` | the demo (6b) in a real browser at 390 and 1440 px: opens signed in, saves an expense, keeps it after a reload, nothing blocked | new |
| `APP_URL=... npm run test:attack-ui` | script injection on every screen, frame refusal, removed staff lose the saved copy; run on dev (5173) and preview (4173) | pass on both |

**On GitHub:** `.github/workflows/tests.yml` runs all of the above on every push, on ubuntu-latest with Playwright's own Chromium and the Supabase CLI. It passed in full on GitHub on Dec 24, 2026 (commit bddaa5c). It needs Node 22, because supabase-js needs the built-in WebSocket.

**Notes on the tests:**
- The tests turn on `app_settings.anyone_can_create_company` with the service key, because they make several companies.
- The e2e test confirms sign-ups by fetching the link from Mailpit.
- In this container the browser is Chromium from @sparticuz/chromium at `/tmp/chromium`.
- api.open-meteo.com is blocked here, so the tests mock the forecast.
- Screenshots go to `test-shots/` (gitignored).

## 6b. The stand-alone preview

`npm run demo` builds it and opens it on http://localhost:4174. `npm run build:preview` only builds `dist-preview/`: the app with no server, for showing on a phone (for example as a claude.ai artifact).
- `scripts/build-preview.mjs` runs `next build` with `GILING_PREVIEW=1`. `next.config.ts` then uses a server address that does not exist, relative paths and `dist-preview/`. The script adds the Google Fonts link and a `claude:search` meta tag.
- `Start.tsx` then runs `preview-start.ts` first, which puts `preview/preview-data.json` (dates moved forward to today, by whole days) and a made-up session for `pemilik@contoh.id` into localStorage (or memory, if storage is blocked), then starts the app. The frame refusal and the offline copy are left out there only.
- In db.ts, `PREVIEW` makes myOrgs, loadOrg, flush, update, insert and remove work on the saved copy: `preview.apply` and `preview.change` do what the triggers and views would (net_kg, total_rp, the advance cap, approvals, paid times, expected cash, stock, advance and order totals). Downloads and printing do nothing inside a viewer's frame.
- To refresh the sample: `npm run db:start`, `npm run dev`, then `CHROME_PATH=... node scripts/preview-data.mjs`.
- The real build has none of this (check: `grep -rl preview.invalid out` prints nothing).

## 7. Bugs already found and fixed (don't bring them back)

**Dec 23:**
- Every button reported `type=submit`, and a check on that swallowed all clicks.
- A new mill insert failed its own read rule. Fixed with `can_see_mill(org, id)`.
- Generated columns are empty inside BEFORE triggers, so they are excluded from the `locked` comparison.
- The `:root` CSS variables were missing.
- A demo bulk insert had mixed keys, which caused a null `paid`.
- A weak random generator gave the demo gaps, so it now uses mulberry32.

**Dec 24, speed and bug pass:**
- Opening took more than 2 minutes with big data.
- crypto.randomUUID is missing on plain http.
- A login that ran out while sending dropped records. It is now retryable, and the session is renewed first.
- Background refresh wiped forms being typed in.
- The sign-up toggle got mixed up. Modes are now explicit with `data-authmode`.
- PASSWORD_RECOVERY fired again after the new password was saved (`recoverDone` flag).
- After sign-out and sign-in, the app landed on settings.
- Mailpit was not started locally.
- The WhatsApp icon shrank to a dot (`flex:none`).
- The × wrapped onto its own line (`.tlp`).
- Zero showed as "Rp0,0 jt".

**Dec 24, security pass:** 10 of the 18 attacks first got through:
- The table list was shown with no login.
- A truck could be re-linked to another company's farmer by editing it.
- The clerk could record a purchase as paid, and backdate or future-date records.
- The accountant could delete sales.
- The operator could rename or remove machines.
- There were no size or count limits.
- Sign-up was auto-confirmed locally, which allowed an invite takeover.
- 6-character passwords were accepted.

Also fixed:
- Database refusals showed as "needs signal".
- A refused record blocked the outbox.

**Dec 24, new features pass (speed and attacks):**
- `advance_balance` worked out each farmer's sum separately: 0.5 s for one big company.
- The first daily-cap version used `from_app()` inside a SECURITY DEFINER trigger, where it is always false, so the cap never fired. The attack test caught it.
- A cap counted by created_at could be dodged by backdating; it now counts by updated_at.
- The delta refresh treated rows seen again in the 60 s overlap as changes, so it re-read totals every time (`anyNew`).

**Dec 24, oversight pass:**
- Long toast messages were cut off on phones (`white-space:nowrap`); they now wrap.
- Removing a mill for good (SQL editor) failed: its advances' mill_id set to null hit the locked rule. `only_hide_or_pay` now allows that outside the app.
- The photo viewer failed: db.js's `const URL` hid the browser's URL, so `URL.createObjectURL` was undefined.
- `M.approvals` took 0.5 s with 20,000 purchases (findIndex in a filter); it now uses a Set and a memo.

**Dec 24, mills, permits and tax pass:**
- The add-mill sheet's capacity field took whole numbers only (step 1), so a decimal like 35.5 blocked the form. It now takes any number.
- A new `.row .plusc` style broke the add-mill button's look; renamed to `.pls`.
- The yearly tax return pointed at the date already gone (31 March of this year in December); it now points at the next one.
- The "how it is worked out" lines overlapped on phones because the hidden colour square left an empty grid column.
- Research note: KBLI 10611 is not rice in KBLI 2025; rice milling is 10631 ("Industri Penggilingan Padi dan Penyosohan Beras").

**Dec 27, moved to React and Next.js:** the sums, database code and tests kept their logic; only the screens were rewritten. Old and new were clicked through side by side with the sample mill (about 550 screens on 27 paths, every role, both sizes) and drew the same thing. Differences left on purpose:
- A purchase refused for a missing photo no longer adds a new farmer again on the next try.
- In English, an order alert says "rice" straight after switching language (it kept "beras" until the next refresh).
- The red line in the add-record sheet goes away when you start correcting.
- Screens no longer jump or play their opening animation again on a background refresh, and the swipe cards stay where they are.
- An unknown address shows a small "not found" page on hosts that support it.
Good to know: Next.js writes small start-up scripts in the page, so the CSP needs their fingerprints (finish-build.mjs); the offline copy must keep the address `/sw.js`, so phones that have the old version update themselves; the app's address must stay the same, or phones lose records not sent yet.

## 8. Git

- Repo: `agiewinata/Factory_tool`. The default branch is `claude/project-thread-czi9kz` (there is no `main`); it still holds the version from before React. The React and Next.js version is on `nextjs-screens`, until the owner says to merge it.
- Do not open a pull request unless the owner asks.
- The repo is public: never commit keys, `.env` or personal data. `npm audit` is at 0.
- Commits so far:
  - 41e3b11 phase 1
  - 5c95ac1 speed and bug pass
  - 5e0fb71 payments, history, Excel, WhatsApp
  - 559d892 security hardening
  - 8fc76a7 this guide (AGENTS.md, CLAUDE.md)
  - then: backup button, 2-step login, privacy notice and erase button, staff guide, tests on GitHub

## 9. Open items

**Waiting on the owner:**
- Create the Supabase cloud project.
- Run the 8 SQL files in order.
- Apply the dashboard settings in README "Keeping it safe": confirm email on, secure password change, 8-character minimum, Site URL, no service key in the app, TOTP on, own SMTP sender.
- Accounts only the owner can make: own email sender (SMTP), Supabase Pro for restorable backups and no pausing, Sentry for error reports, a second Supabase project as a test copy, hosting on Cloudflare Pages or Netlify.
- Host on https.

**Not verified from the container:**
- A real cloud Supabase project.
- Real WhatsApp sending.
- The real weather API.
- Real https hosting headers, and `vercel.json` with Next.js (its rewrite was changed, not tried).
- A real phone that has the old version installed, updating itself to the new one.

**Ideas not done (ask before doing):**
- Slimming supabase-js, about 98 KB gzip. Replacing it risks login bugs.
- A cap on records per day per mill, against a stolen staff login.
- Turning off pg_graphql in the cloud. It is harmless with the current grants.
- Phases 2 to 5: sensors, dryer, regional prices, billing and trials.
- Importing the mill's existing records from Excel or paper books. This needs a sample of how they keep them now.
- Price by moisture (a price table that fills in the price at the gate). The owner skipped it for now.
- Printing on a real Bluetooth printer is not tested. Only the bytes and a pretend printer are. Printers differ: if one doesn't work, check which service and characteristic it uses (printer.ts `SERVICES`).

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
