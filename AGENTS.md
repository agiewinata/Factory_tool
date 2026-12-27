# Notes for the next AI agent or developer

Read this first. It says what Giling is, how it is built, the rules that must keep holding, how to run and test it, and what is left. `README.md` is the owner's guide; this file is yours.

## 1. What this is

**Giling** is a rice mill management app for a family rice milling business in Indonesia: one web app for phone and computer. Under 1000 px wide it shows the phone design, wider the web (computer) design. `#phone` / `#web` in the address force one.

People record the day (trucks, paddy bought, milling results, sales, stock counts, machine service, expenses, farmer advances called kasbon, buyer orders, cash counts, permits). The app works out stock, profit per kg, break-even, a buy-or-wait calculator, charts, farmer ranking, money owed, alerts, warning signs of cheating and the 0.5% income tax. It also makes WhatsApp receipts and a daily report, Bluetooth receipts, Excel files and the owner's backup. New records can be made with no signal.

**Phase 1 is built:** companies with their mills, daily use. Not built: sensors, live dryer readings, prices from other regions, billing and trials (phases 2 to 5 of the backend plan, a doc in the owner's project).

**What the owner wants:**
- Plain, simple language when you explain things, and in comments and on screen. No jargon.
- Code: no giant files (about 200 lines at most), few `if` statements, no redundancy, efficient.
- One page file with its own address per feature ("devide each feature into one page", Dec 27, 2026).
- Our own API, with Neon as the database ("also like make your own api and connect to neon", Dec 27, 2026). It replaced Supabase completely.
- React with a framework they know. Next.js was our pick.
- The simplest thing that works, and no bugs: test in a real browser at phone and computer sizes before you push.
- Indonesian first, English as well.

**Approved design (do not change without asking):** black text on white. Colour only for profit, loss and warnings. The mills are swipe cards on the phone.
**The redesign of Dec 28, 2026:** the owner asked to take away what looked made by AI, and to change the app the way a very critical test user said. What came out of it, keep it:
- One yellow button (record something), one black button per screen, the rest outlined or underlined. No tiles, no coloured boxes, no drawings, no explaining sentence under a title.
- The most important number of a page stands on top and is the biggest thing on it. Letters are never smaller than 14 px (13 in the bar at the bottom), buttons never lower than 44 px. "Bigger letters" in settings makes all of it bigger.
- Money is written out in full up to 10 million. A date box shows its date in words below it.
- Nothing is chosen for people that costs money: paying asks "cash or transfer" first, and the button says the amount.
- A new farmer or buyer is only made on purpose. A name that is nearly the same is offered first.
- A number that is filled in is a real one (the last price of the same thing), or the box is empty. Never a made-up one.
- What was done can be taken back in the message that says so.
**The owner's rule for the computer (Dec 27, 2026: "for the website dont use side by side card, instead just make all the card vertically"):** everything stands in ONE column. Never put cards, blocks or big-number tiles next to each other; a new block goes below the last one. Tables, charts, the side menu, and a label with its value on one line keep their shape.

## 2. How it is built

- **Next.js 16** (App Router, Turbopack), **React 19**, **TypeScript 6** (stay on 6 until Next.js supports 7). It needs a host that runs a Node server; it is no longer a folder of plain files.
- **Pages** are static HTML and drawn only in the browser, because they need what the phone saved.
- **API** routes in `src/app/api`, shared code in `src/server`. They talk to any Postgres 16 or newer through `pg` (made for Neon's pooled address).
- **The rules live in the database:** each request runs as the signed-in person in one transaction, so row-level security, triggers and limits in `db/*.sql` decide everything. A mistake in a route cannot show one company's data to another.
- **Logins:** Better Auth inside the app. **Emails:** `nodemailer` through `SMTP_URL`. **Photos:** in the database, or in S3-style storage through `aws4fetch`.
- **Look:** plain CSS in `src/app/styles/` (base, controls, lists, record, charts, shell). Tailwind 4 is there for new work, without its reset and in a lower layer, so our own styles always win.
- Others: Golos Text (the letters, bundled) and Phosphor (the icons, only the drawings we use, in ui/icon-paths.ts), `fflate` (zips .xlsx files). `npm audit` was at 0 on Dec 27, 2026.

### File map

```
src/app/layout.tsx              around every page: components/Start.tsx. manifest.ts, not-found.tsx
src/app/<address>/page.tsx      one file per page (28). page.tsx itself is "/"
src/app/api/<feature>/route.ts  one small file per feature: the table, and the columns that may be sent
src/app/styles/                 the look, by subject; globals.css joins it with Tailwind
src/components/Start.tsx        first thing that runs: refuses frames, registers sw.js, runs lib/boot.ts, then Giling
src/components/Giling.tsx       sign-in gates, then PhoneApp or WebApp with the page inside; toast; photo viewer
src/components/phone/, web/     the two designs around a page: the bar at the bottom, the menu on the left
src/components/home/            the parts of the first page, the same for both
src/components/shared/          parts that pages of both sizes use
src/components/record/          the sheet: RecordSheet picks what it shows, FlowSheet runs the steps, OpenRecord shows a saved record,
                                PaySheet pays, NamePicker finds a person, forms/ has the forms
src/components/auth/, ui/       signing in and starting; building blocks (Page, PageLink, Form, Money, Row, Layout, Icon, Toast, AskBox)

src/lib/pages.ts                THE list of pages: address, icon, page above, who may open it, what waits there
src/lib/i18n.ts, words/         every word, id and en (both, always), one pair of files per subject. Page names under `pages`
src/lib/store.ts, view.ts       all state in one object S; V = makeView(S): everything the screens show
src/lib/model.ts, model/        every sum, one file per subject. Pure functions, no DOM. The roles table CAN is in people.ts
                                (screen only). model.ts only passes them on; basics.ts and daily.ts are shared inside
src/lib/lines.ts, details.ts    every kind of record on one line, and opened; who may delete or correct it. changes.ts: the log in words
src/lib/actions.ts              small taps, toasts and the sheet. saves.ts: one-tap changes (delete, pay, approve). save-forms.ts: forms
src/lib/flow.ts, flow-check.ts, flow-save.ts   one record being typed in the sheet: steps, checks, saving
src/lib/months.ts               a month of longer ago, asked from the server when someone picks it
src/lib/session.ts, login.ts    who is signed in, opening and signing out; the sign-in, 2-step and company forms
src/lib/api.ts, records.ts      every request goes through api(); the route of each table, photos
src/lib/load.ts, sync.ts        loading a company (all, then only changes); uuid, isRetryable, mergeRows, newestChange
src/lib/outbox.ts, refresh.ts   records waiting on this phone; sending, fetching and redrawing
src/lib/storage.ts              localStorage. boot.ts, background.ts, nav.ts, offline.ts: opening, listening, moving, sw.js
src/lib/preview.ts, preview-rules.ts   the demo: answers the API's requests from the browser
src/lib/receipt.ts, report.ts, printer.ts, xlsx.ts, files.ts, qr.ts, weather.ts, format.ts, demo.ts, types.ts

src/server/http.ts              route(): same site, signed in, size limits, answers. db.ts: pool() and asPerson()
src/server/records.ts           records(table, { add, change }): POST, PATCH and DELETE of one table
src/server/sync.ts, sync-parts.ts   GET /api/sync as one SQL question. history.ts: one month of one list. me.ts, backup.ts, company.ts
src/server/login.ts, login-rules.ts, auth-route.ts   Better Auth, our rules on top, which login routes are open
src/server/limits.ts, mail.ts, photos.ts, photo-store.ts, errors.ts

db/01 to 13                     the database, in order (section 5)
scripts/db-setup.mjs            npm run db:setup. db-connect.mjs: reads .env, for scripts and tests
scripts/finish-build.mjs        after next build: safety rules in every page, and public/sw.js from sw.template.js
scripts/demo.mjs, preview-data.mjs   npm run demo; making preview/preview-data.json again. ts-hooks.js: src/ in plain Node, for this and for a unit test
public/                         privasi.html (id + en), panduan.html (staff guide, id), pages.css, icons
next.config.ts                  safety headers, demo folder, Wi-Fi addresses that may open the dev server
```

### Settings (.env, see .env.example)

`DATABASE_URL`, `BETTER_AUTH_SECRET` (made by db:setup), `APP_URL` (online only), `SMTP_URL` + `MAIL_FROM`, and for photos in object storage `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `PHOTO_BUCKET`. For tests and work only: `TEST_DATABASE_URL` (test:db uses it instead of DATABASE_URL), `RATE_LIMITS=off` (ignored in production).
- Without `APP_URL`, logins only work on localhost and on this computer's own Wi-Fi addresses, over http.
- `BETTER_AUTH_SECRET` also protects the saved 2-step keys. Changing it signs everyone out and breaks 2-step login for those who have it.
- Without `SMTP_URL` the link is printed in the terminal; in production (`npm start` too) sending answers `NO_MAIL`.

## 3. Pages and screens

- **Opening:** layout → `Start` (nothing is drawn on the server) → `boot()` (demo answers, language, phone or computer) → `Giling`. Its `Gate` shows what comes first, whatever address was opened: the 2-step code, signing in or a new password, starting a company, then the page.
- **`OpenPage`** looks the address up in `pages.ts`. Someone who may not open a page goes to `/`. This is only for the screen; the database decides what they can read.
- The phone has four tabs (`/`, `/profit`, `/alerts`, `/menu`) and the + button. `/menu` is only for the phone; the computer has the side menu. Both read `GROUPS`.
- **One store.** Change `S` only through `set()` and the functions around it. A component reads `useApp()` (`{ S, V, data, t, f, isId }`), or `useBase()` before a company is open. Don't work the same thing out again in a component. Which page is open is in the address, never in `S`.
- **Links:** `<PageLink to="expenses">` in a component, `goTo()` from other code. Never write an address by hand.
- **Forms:** `SaveForm` with `Field`, `Pick`, `DateField`, `MoneyField` (dots while typing) and `NameField` (someone we know, or new on purpose). Inputs are uncontrolled, so a refresh in the background never wipes what someone is typing. A second tap while saving is ignored.
- **Tests find things** by `data-...` attributes and ids (`data-page`, `data-flow`, `data-save`, `form[data-form=...]`, `#p-<page name>`, `#wm`). Keep them.
- `style={{...}}` on an element is fine. A `<style>` tag, a style string or an inline script is blocked in the built app.

**Adding a page:** 1. `src/app/<address>/page.tsx`: `'use client'`, one line of comment, `<Page name="...">` with the content. 2. Its name in `PageName` and a line in `PAGES` (and in `GROUPS` or `SETTINGS`) in `lib/pages.ts`. 3. Its name and line under `pages` in both languages. TypeScript complains until all are there. The offline copy picks it up by itself.

## 4. The API

`route()` in `http.ts` does the same for every route: `sameSite` → `signedIn` → the work → JSON with `no-store`. The work happens in `asPerson(userId, ...)`: `begin`, `set_config(..., true)` for role `app_user`, `app.user_id`, UTC and a 15 s limit, then `commit`. All settings end with the transaction, because Neon's pooled address (PgBouncer, transaction mode) gives the connection to someone else afterwards. So: no session settings, `LISTEN`, session locks or named prepared statements.

| Route | What |
|---|---|
| `/api/auth/[...all]` | Better Auth, only the 11 routes listed in `auth-route.ts` |
| `GET /api/me` | `{ user, orgs, mine }` |
| `GET /api/sync?org=&since=&more=` | everything on screen, or only the changes (section 7) |
| `GET /api/history?org=&list=&month=YYYY-MM` | one month of `buys`, `runs`, `sales`, `expenses` or `activity`, however long ago |
| `GET /api/backup?org=` | every record, hidden ones too; owner only. Photos are not in it |
| `POST`, `PATCH /api/company` | `{ name, mill, capacity }` → `create_org()`; `name`, `approve_over_rp` |
| `POST`, `PATCH ?id=` | gate, purchases, milling, sales, stock, expenses, advances, orders, cash, permits, payments, farmers, buyers, mills, machines |
| `PATCH /api/tax?org=`, `POST`, `PATCH` and `DELETE /api/team` | tax details; staff (PATCH: only the name) |
| `PUT`, `GET /api/photos/<mill id>/<purchase id>.jpg` | scale photo; an existing one is kept and answers 200 |

- **POST** takes one row or a list of up to 500 (all or none). The browser makes the `id`. Sending the same id twice saves it once and gives back the saved row. **PATCH** or **DELETE** that touches nothing answers 403 `42501`.
- Only the columns in the route's `add` and `change` lists get through, as plain values. Column names come from those lists, values are always parameters.
- **Errors:** `{ code, message, hint? }`. 42501 → 403; 23505, 23503 → 409; P0001, 22xxx, 23xxx → 400; `no_login` 401; `bad_request` 400; `other_site` 403; `too_big` 413; `too_many` 429; no database 503; anything else 500 `server` without details. Only messages our own rules raise are passed on. The browser translates by hint, then code (`WORDS` in actions.ts and login.ts).

**Adding a feature with its own table:**
1. `db/14_<name>.sql`: table, `enable row level security`, grants to `app_user`, policies with `my_mill_ids` or `my_org_ids`, and its triggers (stamp, z_touch, audit, guard, locked, guard_new, limits, links).
2. `src/app/api/<name>/route.ts` with `records(...)`, and its line in `ROUTES` (lib/records.ts).
3. For the screens: `types.ts`, `sync-parts.ts` + `sync.ts`, `CHANGING` in load.ts, `LISTS` in outbox.ts, `TABLES` in backup.ts, `RECORDS` in preview.ts.
4. Tests: `samples` and `changes` in tests/api/api-help.js, `MAY` in attack-every-table.test.js, `TABLES` in attack.test.js, and attacks of its own.

## 5. Database

`npm run db:setup` runs `db/*.sql` in name order, each once, completely or not at all, and remembers them in `public.db_files`. **Never edit a file that ran on a real database: add `14_...sql`.** Use `NOT VALID` for new checks on tables that have rows.

| File | What is in it |
|---|---|
| 01_login | role `app_user`, schema `auth` (users, sessions, accounts, verifications, two_factors, rate_limits), `auth.uid()` |
| 02_company_tables | organizations, mills, memberships, farmers, buyers, machines, tax_settings, permits, audit_log, app_settings |
| 03_record_tables | gate_visits, paddy_purchases, milling_runs, orders, sales, stock_adjustments, expenses, advances, cash_counts, scale_photos; indexes |
| 04_who_may_what | `my_email()` and the role functions, grants, all row rules (one table lists read, add and change per table) |
| 05_checks | `from_app`, `guard_update`, `guard_insert`, `only_hide_or_pay`, `check_links`, `drop_gone_order`, `check_permit`, dates |
| 06_limits | `limit_rows`, `create_org` |
| 07_money | advances (`advance_left`, `cap_advance`, `check_repay`, `check_unadvance`, `lock_farmer`), `money_stamp`, `cash_expected` |
| 08_photos_history | photo rules, `check_photo`, `write_audit` |
| 09_totals | views: mill_stock, advance_balance, order_status, monthly_turnover, activity, org_people |
| 10_triggers | one table: which check runs on which table, and when |
| 11_payments | cash or transfer, payments in parts, the owner's no with a reason, taking back a yes. New versions of `money_stamp`, `check_unadvance`, `cash_expected` |
| 12_names | staff have a name; the owner may change it |
| 13_corrections | `replaces` (the right record says which wrong one it stands for), undoing a delete, the operator sees the stock, the log knows what a correction changed. New versions of `only_hide_or_pay`, `mill_stock`, `activity` |

- **Roles:** the app connects as the database's owner (on Neon not a superuser) and turns into `app_user` (nologin) per request. `app_user` gets only what the files grant. New functions are closed to everyone by default; grant each one by name.
- **Only the login code, the try limits and `db:setup` work as the owner.** Everything about records must go through `asPerson`.
- **People** belong to a company by confirmed email (`memberships.email`, lower case). `mill_id` null means all mills; owners always have null. `my_email()` answers only for a confirmed, not banned person, and every rule goes through it.
- **Records are never edited or deleted for good.** A mistake is hidden (`deleted_at`) and recorded again with `replaces`, so two phones never overwrite each other and the log can say "3.971 kg is now 3.970 kg". `check_fix` allows one replacement per record, by someone who may delete.
- **Undo:** for five minutes after it, whoever may delete a record may bring it back (`may_undo_hide`). Not a cash count, a payment, a repayment, a purchase that paid off an advance, or a record that was replaced. The owner may take back a yes for as long, unless it was used or the cash was counted since (`stamp_yes`). Stock is the sum of the moves, never typed in.
- Money is whole rupiah, weight kg, times UTC. `net_kg` and `total_rp` are generated columns, so they are empty inside BEFORE triggers.
- **Triggers at the same moment run by name:** `gone_order` before `links`, `locked` before `money`, `z_touch` last.
- **`from_app()` is always false inside a SECURITY DEFINER function.** Those read `current_setting('role', true) = 'app_user'` instead.
- Limits per day count by `updated_at`, which the server sets, so a backdated record cannot dodge them.
- The views (except `mill_stock`) run with the owner's rights and filter themselves with `my_org_ids` / `my_mill_ids`, `security_barrier` on. So a gate clerk sees a farmer's whole advance, and the operator sees deliveries without reading sales.
- Advances: `cap_advance` lowers what a purchase keeps back to what is still owed, so no purchase is refused or lost. It, repayments, hiding and approving take the same lock (`'advance:' || farmer_id`). Advances that wait for the owner do not count.
- **Payments in parts** are rows in `payments`. `paid` on the purchase or sale stands for the last part: what is left then. Never more than what is due (`check_payment`), and the numbers of a record are locked once a part is paid.
- Cash: expected = last count + paid sales + repayments − paid purchases (without the part kept back) − approved expenses − approved advances at that mill since then, **and only what went in cash** (`paid_how`, `how`). The first count has nothing to compare with. `cashSince` in model/money.ts is the same sum for the owner's screen.

### Who may do what (the database decides; `CAN` in lib/model/people.ts only hides buttons)

| | owner | manager | clerk | operator | accountant | viewer |
|---|---|---|---|---|---|---|
| trucks: read / add, close, hide | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | | ✓ / | ✓ / |
| purchases: read / add | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | | ✓ / | ✓ / |
| milling results: read / add | ✓ / ✓ | ✓ / ✓ | | ✓ / ✓ | ✓ / | ✓ / |
| sales and buyers: read / add | ✓ / ✓ | ✓ / ✓ | | | ✓ / | ✓ / |
| orders: read / add, close, hide | ✓ / ✓ | ✓ / ✓ | | ✓ / | ✓ / | ✓ / |
| farmers: read / add / erase details | ✓ / ✓ / ✓ | ✓ / ✓ / ✓ | ✓ / ✓ / | ✓ / ✓ / | ✓ / / | ✓ / / |
| stock counts, and the stock itself: read / add | ✓ / ✓ | ✓ / ✓ | | ✓ / | ✓ / | ✓ / |
| pay in parts, take a payment back | ✓ | ✓ | | | parts of sales | |
| mark a purchase paid | ✓ | ✓ | | | | |
| mark a sale paid | ✓ | ✓ | | | ✓ | |
| hide purchases, milling, sales, stock, expenses, advances | ✓ | ✓ | | | | |
| expenses: read / add | ✓ / ✓ | ✓ / ✓ | | | ✓ / ✓ | ✓ / |
| advances: read / give, take back | ✓ / ✓ | ✓ / ✓ | ✓ / only off a purchase | | ✓ / | ✓ / |
| cash counts: read and add / hide | ✓ / ✓ | ✓ / | | | ✓ / | |
| approve, set the limit and the photo rule | ✓ | | | | | |
| scale photos: see / send | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | | ✓ / | ✓ / |
| machines: read / add, change | ✓ / ✓ | ✓ / ✓ | ✓ / | ✓ / only "serviced" | ✓ / | ✓ / |
| mills: read / add, change | ✓ / ✓ | ✓ / | ✓ / | ✓ / | ✓ / | ✓ / |
| permits: read / add, renew, hide | ✓ / ✓ | ✓ / ✓ | | | ✓ / | ✓ / |
| tax details: read / change | ✓ / ✓ | ✓ / | | | ✓ / ✓ | ✓ / |
| sales per month (`monthly_turnover`) | ✓ | ✓ | | | ✓ | ✓ |
| who changed what (`activity`), team, backup | ✓ | | | | | |
| staff names (`org_people`) | ✓ | ✓ | | | ✓ | |

Someone with one mill gets all of this for that mill only. Everyone reads their own team row.

## 6. Security: what must keep holding

`tests/db/attack*.test.js` attack the database as someone who already got past the API; `tests/api/*attack*` and `login.test.js` attack the API. Every attack must fail. If you add a table, column, route or role, add attacks.

- **No login:** 401 before the database is asked anything about records. `app_user` without a person reads and writes nothing.
- **`app_user`** has no TRUNCATE, TRIGGER, REFERENCES, and DELETE only on memberships. It cannot touch the login tables, `audit_log`, `app_settings` or `db_files`, nor add organizations or tax_settings (only `create_org()` does). It may run only `auth.uid`, `create_org`, `my_email`, `has_org_role`, `has_mill_role`, `can_see_mill`, `is_org_owner`, `my_org_ids`, `my_mill_ids`, `from_app`, `scale_mill`, `may_undo_hide`.
- **`guard_update`:** id, company, mill, who and when never change. Trucks and orders can only be closed or hidden, and a closed order stays closed. The operator changes only `last_service_on`.
- **`guard_insert`:** nothing more than 10 minutes in the future. Old records only by owners and managers, up to 400 days back; trucks up to 14 days (offline phones); the accountant's expenses up to 45 days. `paid: true` needs the right to pay.
- **Set by the server only:** created_by, updated_at, paid_at, approvals, expected cash, a photo's sender. Only the owner approves or refuses, never on a hidden record. Paying above the limit without a yes: 42501, hint `needs_ok`. Paying what the owner refused: hint `said_no`, also for the owner, who first has to say yes.
- **Limits:** 5 companies per person; 50 mills, 200 staff and 300 permits per company; 100 machines and 500 open orders per mill; in 24 hours 300 expenses and 50 cash counts per mill and 500 advances per company. Texts have a length limit and no control or text-direction characters.
- **Starting a company** needs `app_settings.anyone_can_create_company`, or no company yet, or already owning one. Else P0001, hint `no_new_company`. The default is false.
- **Photos:** path `<mill id>/<purchase id>.jpg`, at most 400,000 bytes, must start like a JPEG, never replaced or removed. The row in `scale_photos` decides who may see it, also when the file is in the bucket (then `data` is null). The bucket must be private. With storage on, the upload happens inside the transaction, so a failed upload leaves no row.
- **Requests:** a change needs an `Origin` of our own host (`APP_URL`, `x-forwarded-host`, or `host`) or none at all. A refusal is written in the server's log with both addresses. JSON at most 100 KB, login requests 10 KB.
- **Logins:**
  - Cookie: httpOnly, SameSite=Lax, 60 days, renewed when used. It is looked up in the database on every request, so an ended login stops at once.
  - Email confirmation must stay on: people join a company by their email. Signing up again before confirming deletes the older, unconfirmed account, so nobody can claim an invited address first. Answers never tell who has an account.
  - Passwords have at least 8 characters. A new password by email ends all logins.
  - 2-step: no login exists until the code is right, and no device is remembered. Turning it on ends all other logins. Five wrong codes: start again with the password.
  - Banned (`auth.users.banned`): `my_email()` answers nothing, their logins are deleted, no new one is made.
  - Tries (kept in `auth.rate_limits`; counts older than a day go when someone signs in): sign-in 10 a minute per address and 30 in 10 minutes per account; codes 10 a minute; sign-up 10 and new password 5 in 10 minutes; 5 emails to one address in 10 minutes. The address comes from `x-forwarded-for`, so the app belongs behind a host that sets it.
- **The browser:**
  - React writes every value as text. Never use `dangerouslySetInnerHTML`.
  - `finish-build.mjs` puts a Content-Security-Policy with the fingerprints of the page's own start-up scripts in every page: only our own code, and requests only to our server and api.open-meteo.com. The headers in `next.config.ts` add no frames, nosniff, no-referrer, HSTS and more. `Start` refuses frames too.
  - Signing out deletes `giling:data:*` and `giling:me` first, also with no signal; the server is told later (`giling:signedout`). `forgetCompanies` drops companies someone was removed from. Records not sent yet stay for their owner.
- **Secrets** are only in `.env` (gitignored) or at the host. The repo is public. Nothing secret may start with `NEXT_PUBLIC_`.

## 7. Sync, offline and speed: don't regress these

- **Outbox:** `queue()` gives a record its id and keeps it in `giling:outbox` with the person's email. `flush()` sends oldest first, one at a time; a person sends only their own. A scale photo goes before its purchase. Changes to saved records (paid, approve, hide, settings) need signal.
- **`isRetryable`:** only a code the server gave on purpose (5 characters, `bad_request`, `too_big`, `not_found`) means "refused": the record leaves the phone with a message. Everything else, also 401, 408, 429 and 5xx, is kept and tried again. So never answer a passing problem with one of those codes.
- **`uuid()`** works without `crypto.randomUUID`, which is missing on plain http.
- **`GET /api/sync`** is one question to the database. First load: 90 days, plus every unpaid purchase and sale, open orders, all advances and permits. After that `since` holds the newest `updated_at` per list, and the server looks back one extra minute. `orderStatus`, `turnover`, `owedBuys` and `owedSales` are null when nothing changed: keep what you have. Trucks, purchases, milling and sales come in pages of 3000; `more` names where to go on.
- `load.ts` merges the changes, loads everything again every 15 minutes, and when the list of mills changed. The copy is in `giling:data:<company>`.
- **`refresh()`** runs one at a time and redraws only when records changed. News is checked every minute and when the app comes back in view. On Neon this keeps the database awake while any screen is open, which uses its monthly hours.
- **sw.js** keeps every page, its Next.js content (the `RSC` requests) and every file, never an API answer. Its address must stay `/sw.js` and the app's address must stay the same, or phones lose records that were not sent. A new version takes over and reloads the page. It is off under `npm run dev` and in the demo, and needs https or localhost.
- **Speed:** Jakarta is a fixed UTC+7 in `dayKey` (Intl per row once took minutes). `MEMO` in model/basics.ts and the view in store.ts remember results per data object: never change what they return, make a new object. Policies use `in (select my_mill_ids(...))`, worked out once per request instead of per row.
- **Costs:** `millTerms` uses expenses ÷ rice over 30 days when there are both, else the mill's setting. **Tax:** the numbers of the 0.5% rule are in `M.TAX`; if the law changes, change those (model/tax.ts) and `taxWhy`, `taxPerson` in words/id-legal.ts and en-legal.ts.

## 8. Running and testing

Node.js 22.18 or newer (the quick tests load .ts files directly). Any Postgres 16 or newer will do for work and tests; the login needs `createrole` and must own the database.

```
npm install
copy .env.example to .env and fill in DATABASE_URL
npm run db:setup
npm run dev                       # :5173
npm run build && npm start        # :3000 (or -- -p 4173), with the safety rules and sw.js
npm run demo                      # :4174, no database
npm run types
```

Everything must pass before you push. **Never point the tests at the real database:** they make people and companies.

| Command | What it covers | Needs |
|---|---|---|
| `npm test` | sums, sync helpers, receipts, report and printer bytes, Excel (read back with Python's openpyxl if installed), tax and permits, QR code, photo storage | nothing |
| `npm run test:db` | who may do what, and the attacks (SHOW=1 prints each refusal) | a database after db:setup |
| `npm run test:api` | every route, paging, photos, logins, limits, attacks | the app running at `APP_URL` (default http://localhost:5173; the built app works too), and in `.env` its DATABASE_URL and `SMTP_URL=smtp://127.0.0.1:5299`; the test is that mailbox. Not with `RATE_LIMITS=off` |
| `npm run test:browser` | every page and flow at phone and computer sizes, each address opened directly, back and refresh, one column on a computer (measured, `layout.mjs`), screenshots in `test-shots/` | the dev server with `RATE_LIMITS=off` and `SMTP_URL=smtp://127.0.0.1:5299`, and its database |
| `npm run test:offline` | the built app with no signal: every page, and a record that is sent later; nothing blocked by the safety rules | `npm run build && npm start -- -p 4173`, `APP_URL=http://localhost:4173` |
| `npm run test:demo` | the demo opens, saves and keeps a record | `npm run demo` running, `APP_URL=http://localhost:4174` |
| `npm run test:attack-ui` | scripts planted in every name never run; frames refused | the app running; try it on the dev and the built app |

- The browser tests take `APP_URL` and `CHROME_PATH`. `e2e.mjs` runs `1-recording` to `6-login` in order; later ones use what earlier ones recorded. Playwright's own browser: `npx playwright-core install chromium`. They answer for api.open-meteo.com themselves.
- `.github/workflows/tests.yml` runs all of them on every push, on Node 22.

### The demo

`npm run demo` builds with `GILING_PREVIEW=1` into `.next-demo`. `boot.ts` then loads `preview.ts`, which gets the same requests as the real API (`answerWith`) and answers them from `preview/preview-data.json`, with the dates moved to today. `preview-rules.ts` does what the triggers and views would do. Everything stays in `giling:demo` in that browser. When you change an API route or a trigger, change it there too. The real build has none of this.

## 9. Bugs already found (don't bring them back)

- **Speed:** Intl date formatting per row; sums per farmer instead of in one pass (`advance_balance`); `findIndex` inside a filter in `M.approvals`; re-reading totals because rows seen again in the one-minute overlap counted as new (now `isNewer`, per millisecond).
- **Lost or stuck records:** a login that ran out dropped records (401 is retryable); one refused record blocked all others; refusals showed as "needs signal" because the error had no status; `randomUUID` missing on plain http.
- **Forms:** a background refresh wiped what someone typed; every button was `type=submit`; whole-number steps blocked decimals like 35.5.
- **Rules that had holes:** a truck re-linked to another company's farmer; clerks recording a purchase as paid or backdated; the accountant deleting sales; a daily cap that never fired because of `from_app()` in a SECURITY DEFINER function; a cap dodged by backdating; a new mill failing its own read rule (`can_see_mill` reads only memberships for that reason); removing a mill for good was blocked by `locked` through `advances.mill_id`.
- **Look:** long toasts cut off on phones; icons shrinking without `flex:none`; Rp0 shown as "Rp0,0 jt"; class names that clash (search `src/app/styles` before you add one); the ask box as a third grid child that halved the side menu (`#W>.wdlg` stands outside the grid).
- **The demo:** never use the remembered sums (`partsOf`, `paymentsOf`) on the demo's own data, because it changes in place. A new column with a date goes in `DATES` in preview.ts, or it stays in the past.
- **Dates:** the yearly return pointed at a day already gone. KBLI 10611 is not rice in KBLI 2025; rice milling is 10631.
- **Next.js:** it writes small start-up scripts in every page, so the safety rules need their fingerprints; it asks for page content with an `RSC` header, so the offline copy needs that too.

## 10. Git

- Repo `agiewinata/factory_tool`, public. There is no `main`: `git remote show origin` names the default branch, which still holds the version from before React. The move to Next.js is on `nextjs-screens`; the new look and what the test user asked for is on `sharper-screens`, made from it.
- Do not open or merge a pull request until the owner says so.
- Never commit keys, `.env` or personal data. `public/sw.js`, `.next` and `.next-demo` are made by the build and stay out.

## 11. Open items

**Waiting on the owner:** the Neon project (Singapore), an email sender, a host with https, their word on the pull request, whether the example company name on the start page should change, and whether `privasi.html` says the right things about their mill.

**Not tried yet:**
- Neon itself and real object storage. Tests ran on a normal Postgres 16 and a stand-in for S3. Neon's pooled address works with PgBouncer in transaction mode: all API tests also passed through PgBouncer 1.22 in that mode, with 3 connections (Dec 28, 2026).
- Any host, Vercel included. After the first time online, check that the page source has the Content-Security-Policy tag and that `/sw.js` opens: both are made after `next build`, and a host that copies the build earlier would miss them. If every save says "needs signal", look for 403 `other_site`: the host does not pass on the right address, and `APP_URL` has to say it.
- `db/11`, `12` and `13` on a database that already has records. They ran on empty ones and twice in a row.
- Real emails, real WhatsApp, the real weather service, a real Bluetooth printer (other printers: `SERVICES` in printer.ts), and a phone with an older version updating itself.

**Known gaps:**
- Photos have no daily limit, and neither do purchases, milling results and sales. A stolen staff login could fill the free database.
- A login keeps the internet address and browser name of the phone (`auth.sessions`), and `privasi.html` does not say so yet.
- Photos are not in the backup file, and there is no tool to move them from the database to a bucket (both kinds do open side by side).
- There is no tool to bring data over from a Supabase project. None was known to be in use.

**Asked for by the test user and left alone (ask the owner first):** signing in with a phone number (each code by SMS costs money), a price that follows the moisture (the owner has to give the table), joining a farmer who is in the list twice (double ones are now prevented), correcting a cash count (count again instead).

**Ideas (ask first):** importing old records from Excel or paper, phases 2 to 5.
