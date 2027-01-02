# Giling

An app for rice mills, for the phone and the computer. You record the day at the mill, and Giling works out the stock and the profit.

Under 1000 pixels wide it shows the phone design. Wider than that it shows the computer design: a menu on the left, and everything else below each other in one column. The words are in Indonesian and English.

## What it does

- **Daily records:** trucks at the gate, paddy bought (weight, moisture, deduction, price), milling results, and sales of rice, broken rice, bran and husk.
- **Stock and profit:** stock is added up from the records. You also see profit per kg, break-even, the best farmers and machine service. A calendar shows which days made or lost money, with the total of a week, a month, 3 or 6 months, or a year.
- **Weather for drying:** the temperature and the chance of rain for the next 12 hours, how long you can dry in the sun, and the days after.
- **Money:** who still has to be paid, expenses, farmer advances (kasbon) that come off the next purchase by themselves, orders from buyers, and simple books per month and year.
- **Farmers:** what each one sold you, what you still owe them, what they still owe you, and their phone number.
- **Receipts and reports:** a receipt or the day's report by WhatsApp, a receipt on a small Bluetooth printer, and Excel files.
- **Keeping it honest:** photos of the scale, the owner's yes above a limit, a daily cash count, warning signs, and a list of who changed what.
- **Warnings and reports:** anyone at the mill can write a warning for everyone there. Staff can also report something to the owner, with a photo, and read the answer.
- **Permits and tax:** a warning before a permit ends, the documents with each permit (PDF or photo), and help with the 0.5% income tax.
- **Mills:** each mill has its own farmers, buyers, stock, cash, prices, limit and warnings. One page puts all mills together.
- **Teams:** six roles: owner, manager, gate clerk, operator, accountant, view only.
- **No signal:** new records wait on the phone and are sent later. Every page opens with no signal once the app has been opened before.

Not built yet: sensors, live dryer readings, prices from other regions, and charging other mills for the app.

## The pages

Each page is its own file: `src/app/expenses/page.tsx` is the page `/expenses`. On a computer, press the letter to open it.

| Page | Address | Letter | What it is for |
|---|---|---|---|
| Semua pabrik (all mills) | `/overview` | M | Every mill next to the others, and everything added up. Only when there is more than one |
| Beranda (home) | `/` | O | Today at the open mill, the weather and the profit calendar |
| Detail pabrik (mill) | `/mill` | D | The open mill: quality, machines, stock, money per kg |
| Untung (profit) | `/margin` | U | Buy paddy now, or wait? |
| Peringatan (alerts) | `/alerts` | A | What needs a look, most urgent first, and writing a warning yourself |
| Laporan (reports) | `/reports` | N | Staff report something to the owner, the owner answers |
| Riwayat (history) | `/history` | R | Every record of a week up to a whole year, with an Excel download |
| Petani (farmers) | `/farmers` | F | Every farmer: what they sold, what is still owed, their number |
| Pembukuan (books) | `/books` | J | Profit and loss, and money in and out, per month and year |
| Lainnya (more) | `/menu` | | The phone's way to all other pages |
| Bayar & tagih (payments) | `/payments` | B | Receipts that are not paid yet |
| Pengeluaran (expenses) | `/expenses` | E | Diesel, electricity, wages, repairs, transport |
| Kasbon (advances) | `/advances` | K | Money lent to farmers |
| Pesanan (orders) | `/orders` | S | What buyers ordered, and what is left to deliver |
| Persetujuan (approvals) | `/approvals` | P | What waits for the owner's yes, the limit, and the photo rule |
| Kas (cash) | `/cash` | C | Count the cash and compare it with the records |
| Tanda bahaya (warning signs) | `/warnings` | W | Records that look odd |
| Riwayat ubah (changes) | `/changes` | G | Who deleted, corrected, paid or changed what |
| Izin usaha (permits) | `/permits` | L | Permits, when they end, and their documents |
| Pajak (tax) | `/tax` | X | This month's tax and how it is worked out |
| Pengaturan (settings) | `/settings` | | Company, language, help, signing out |
| Pengaturan pabrik (mills) | `/settings/mills` | | Size, costs, prices and place of the open mill |
| Hitung stok (stock) | `/settings/stock` | H | Type what is really in the warehouse, also on the first day |
| Tim (team) | `/settings/team` | | Who may use the app, and their role |
| Cadangan data (backup) | `/settings/backup` | | Every record in one Excel file |
| Data pribadi (people) | `/settings/people` | | Erase a phone number or village |
| Login 2 langkah (2-step login) | `/settings/two-step` | | A code from your phone, besides the password |

Every page is about the mill that is open. Its name stands at the top. Tap it to open another mill, or press 1 to 9 on a computer. Only Semua pabrik, Pajak and Pengaturan are about the whole company.

The staff guide is at `/panduan.html` and the privacy notice at `/privasi.html`.

## The API

The pages ask our own API. The API asks the database as the person who is signed in, and the database decides what that person may see and change. Each route is one small file in `src/app/api/`.

| Route | What it does |
|---|---|
| `/api/auth/...` | Sign up, confirm the email, sign in and out, new password, 2-step login |
| `GET /api/me` | Who is signed in, their companies and their roles |
| `GET /api/sync?org=` | Everything a company needs on screen. After the first time, only what changed |
| `GET /api/backup?org=` | Every record, deleted ones too. Only for the owner |
| `GET /api/books?org=&year=` | The totals of a year, per day and per month |
| `GET /api/history?mill=&kind=&year=` | The purchases, milling results or sales of a year |
| `POST /api/company` | Start a company |
| `POST`, `PATCH` on `/api/gate`, `purchases`, `milling`, `sales`, `stock` | Add a daily record, mark it paid or done, or delete it |
| `POST`, `PATCH` on `/api/expenses`, `advances`, `orders`, `cash`, `permits` | The same for money and papers |
| `POST`, `PATCH /api/notices` | Write a warning or a report, answer it, or mark it done |
| `POST`, `PATCH` on `/api/farmers`, `buyers`, `mills`, `machines` | Add one, or change some of its details |
| `PATCH /api/tax?org=` | Tax details |
| `POST`, `DELETE /api/team` | Add someone to the team, or take them off |
| `PUT`, `GET /api/photos/<mill>/<purchase>.jpg` | Send or show a photo of the scale |
| `PUT`, `GET /api/files/<id>` | Send or open a document of a permit, or the photo of a report |

`POST` adds one. `PATCH ...?id=` changes one. Deleting a record only hides it.

## The folders

```
src/app/          the pages, one folder for each, and api/ with the routes. giling.css is the look,
                  figures.css the calendar, the weather and the books
src/components/   the parts the pages are made of: phone/, web/, shared/, record/ (adding a record), auth/, ui/
src/lib/          everything in the browser that is not a screen. model/ has all the sums, words/ every word,
                  pages.ts the list of pages
src/server/       what the API routes share: the database, logins, email, photos
db/               the tables and the rules of who may do what, in plain SQL
scripts/          setting up the database, the demo, and the last step of a build
public/           icons, the staff guide and the privacy notice
tests/            tests for the sums, the database, the API and the screens
AGENTS.md         notes for the next AI agent or developer
```

It is made with [Next.js](https://nextjs.org), React and TypeScript. To change a page, run `npm run dev`, open its file and save. The browser updates by itself.

## Just looking

You need [Node.js](https://nodejs.org) 22.18 or newer. This version is on the branch `each-pabrik`. In this folder:

```
git fetch
git switch each-pabrik
git pull
npm install
npm run demo
```

Open http://localhost:4174. It is the whole app with three sample mills: more than a year of made-up days, up to the moment you open it. It needs no database and no login. What you record there stays in your browser.

**If PowerShell blocks npm** ("running scripts is disabled"), type `npm.cmd` instead of `npm`. For example: `npm.cmd run demo`.

## Set up your own

### 1. Make the database

1. Make a free account on [neon.com](https://neon.com) and press **New Project**.
2. Choose the region **AWS Asia Pacific (Singapore)**. You cannot change it later.
3. Press **Connect** and copy the connection string. Leave **Connection pooling** on, so the address has `-pooler` in it.

The free plan gives a project 1 GB of space and a limited number of running hours each month (checked in December 2026). When the space is full, new records cannot be saved. The [plans page](https://neon.com/docs/introduction/plans) has today's limits.

### 2. Tell the app where it is

```
copy .env.example .env
notepad .env
```

Paste the connection string after `DATABASE_URL=` and save. Do this only once, because it replaces the `.env` you had. The old Supabase values are not used any more.

`.env` holds your secrets. It never goes to GitHub, and you never share it.

### 3. Start it

```
npm install
npm run db:setup
npm run dev
```

`db:setup` makes the tables and adds a secret key for logins to `.env`. It is safe to run again. Run it after every update too: it adds only what is new.

Open http://localhost:5173 and press **Daftar**. There is no email sender yet, so the link to confirm your email shows in the terminal. Open it, then sign in. Make your company, or press **Coba dengan contoh data** to try a sample first.

To see it on your phone, use the same Wi-Fi and open the **Network** address that the terminal shows.

### 4. Send real emails

Staff need a real email to confirm their address or get a new password. With Gmail:

1. Turn on 2-Step Verification in your Google account.
2. Make an [app password](https://support.google.com/mail/answer/185833). Google shows it only once.
3. Fill in these two lines in `.env`. The `%40` stands for the @.

```
SMTP_URL=smtps://name%40gmail.com:app-password@smtp.gmail.com
MAIL_FROM=Giling <name@gmail.com>
```

Stop the app with Ctrl+C and start it again after changing `.env`.

### 5. Photos and documents

You do not have to do anything. Photos of the scale and of reports, and the documents of permits, are kept in the database. A photo is about 200 to 350 KB and a document at most 4 MB, so the free plan has room for only a few thousand.

Need more room? Neon also has file storage ([Object Storage](https://neon.com/docs/storage/overview)), with 5 GB for a project on the free plan and Singapore as one of its regions.

1. In your Neon project, open **Object storage** and press **Create bucket**. Choose **Private**. ([help](https://neon.com/docs/storage/buckets))
2. Press **Connect**, open the tab **Storage** and copy the keys. ([help](https://neon.com/docs/storage/authentication))
3. Fill in the four `AWS_` lines in `.env`, and the bucket's name after `PHOTO_BUCKET=`.

Older ones stay in the database and still open. Do not empty these lines again later, or the newer ones will not open.

### 6. Put it online

Use any host that can run Node or Next.js. A host for plain files only is not enough any more.

- Build with `npm run build`. Start with `npm start`. It uses the port that the host gives, or 3000.
- Give the host the same values as in `.env`, with the same `BETTER_AUTH_SECRET`. The email sender must be filled in too.
- Your laptop then uses the same records as the online app. Make a second Neon project for trying things out.
- Add `APP_URL`: the app's own address, like `https://giling.example.com`. Without it nobody can sign in.
- The address must start with https. Opening with no signal and the Bluetooth printer need that.
- Vercel's free plan is for personal or non-commercial use only ([terms](https://vercel.com/legal/terms)), so a working mill needs a paid plan or another host.

### Tested so far

It is tested on a normal Postgres 16 on a computer and on GitHub. It has not run on Neon itself yet, so try everything once with sample data before you use it for real.

### Adding staff

Open **Lainnya > Pengaturan > Tim** and add the person's email and role. Pick a mill if they should see only that one. They sign up with the same email, confirm it, and see the company.

## Keeping it safe

The database checks every record itself, so even someone who takes the app apart cannot get around the rules:

- With no login you get nothing. A company sees only its own data, and someone of one mill sees nothing of the other mills.
- A report can only be read by its writer and the owner. A document can only be opened by someone who may see its permit.
- Each role does only its own job. The clerk records trucks and paddy at their own mill, and sees how much rice was made today. The operator records milling, and sees who each order is for. The accountant marks sales as paid and does tax and expenses. Only owners and managers delete money and stock records or pay farmers. Only the owner changes mills, prices and staff.
- Records are never rewritten and never really gone. A mistake is hidden and written down again (**Perbaiki** in the history does both), by the owner or a manager. Every change is kept in a list that nobody can edit.
- A record made with no signal keeps the time it was written, up to two weeks back. The history shows when it was sent later. Only owners and managers may enter older records.
- Only the first person, or someone who already owns a company, can start a company. A stranger who signs up gets nothing.
- There are limits on how much one login can add and how often a password can be tried.
- If you take someone off the team, they lose access at once. The copy on their phone goes the next time the app opens with signal.

What you should do:

1. Turn on **Login 2 langkah** in Pengaturan, at least for owners.
2. Download **Cadangan data** every week and keep the file somewhere safe. Photos and documents are not in it. Neon's free plan only goes back 6 hours.
3. Read `public/privasi.html` and change it if your mill works differently. Names and phone numbers are protected by law (UU PDP).
4. Never put real values in `.env.example` or in the code. This project is public.

For these you need the **SQL Editor** in Neon. Write the email in small letters.

```sql
-- Block someone everywhere, at once (false lets them in again)
update auth.users set banned = true where email = 'someone@example.com';

-- Someone lost the phone with their 2-step codes. Make sure it is really them first
delete from auth.two_factors where user_id = (select id from auth.users where email = 'someone@example.com');
update auth.users set two_factor_enabled = false where email = 'someone@example.com';

-- Let anyone start a company, for example when you sell the app to other mills
update app_settings set anyone_can_create_company = true;
```

## Tests

```
npm test               the sums, syncing, receipts and Excel files. Needs nothing else
npm run test:db        who may see and change what, and attacks that must all fail
npm run test:api       logins and every API route, and attacks on them
npm run test:browser   clicks through every page on a phone and a computer
```

There are three more: `test:offline` (no signal), `test:demo` (the demo) and `test:attack-ui` (hidden scripts in names). GitHub runs them all after every push. A green tick means everything passed. A red cross means something broke, and the **Actions** tab shows what.

**Never run the tests on your real database.** They make sample companies and people. `AGENTS.md` says what each test needs.

## Numbers and rules worth knowing

- Profit per kg of rice = selling price + by-products − paddy price ÷ yield − milling cost. Prices and yield are averages of your own last 30 days.
- The milling cost is the number in the mill's settings. Once expenses were recorded in each of the last four weeks, it is your real expenses divided by the rice you milled, over 30 days.
- The cash box counts only what was paid in cash. Every payment says whether it was cash or a bank transfer.
- **Two ways to count profit.** The calendar counts the rice you milled that day, at the average prices of 30 days. The books count the rice you sold that month. In a month where your stock grows or shrinks the two differ. The page says so.
- The tax counts the sales of all mills together, because the law looks at the owner and not at one mill.
- A warning you marked as done comes back when it gets worse, or after a week if it is still true.
- Days are counted in Jakarta time.
- The phone keeps 90 days of records, and everything that is not paid yet, however old. Older numbers are fetched when a page asks for them, so that needs signal.
- **Tax is a helper sum, not advice. Check it with a tax adviser.** The 0.5% tax (PP 55/2022, changed by PP 20/2026) comes from the sales you record. For a person, the first Rp500 million of each year are free. Companies may use it for only a few years. The app warns above Rp4.8 billion a year.
- You type in PPh 21, 23 and 25 yourself. Pay by the 15th of the next month, and report PPh 21 and 23 by the 20th. The yearly return is due on 31 March for a person and 30 April for a company. Rice and paddy have no VAT (PP 49/2022).
