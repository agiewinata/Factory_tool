-- File 3: what happens every day at a mill.
-- updated_at moves by itself on every change (file 5), so phones only download what is new.

-- Trucks at the gate.
create table public.gate_visits (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  plate text not null check (length(trim(plate)) between 1 and 20),
  farmer_id uuid references public.farmers,
  arrived_at timestamptz not null default now(),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.paddy_purchases (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  farmer_id uuid not null references public.farmers,
  gate_visit_id uuid references public.gate_visits,
  gross_kg numeric(10,1) not null check (gross_kg > 0 and gross_kg <= 100000),
  moisture_pct numeric(4,1) not null check (moisture_pct between 0 and 40),
  deduction_kg numeric(10,1) not null default 0 check (deduction_kg >= 0 and deduction_kg < gross_kg),
  net_kg numeric(10,1) generated always as (gross_kg - deduction_kg) stored,
  price_per_kg integer not null check (price_per_kg between 1 and 100000),
  total_rp bigint generated always as (round((gross_kg - deduction_kg) * price_per_kg)) stored,
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  -- the part kept back to pay off the farmer's advance
  advance_rp bigint not null default 0 check (advance_rp >= 0)
    constraint buy_advance_max check (advance_rp <= round((gross_kg - deduction_kg) * price_per_kg)),
  photo text constraint buy_photo_path check (photo is null or photo = mill_id::text || '/' || id::text || '.jpg'),
  paid_at timestamptz,   -- these three are filled in by the database only (file 7)
  pay_ok_at timestamptz, -- the owner said yes to paying it
  pay_ok_by uuid
);

create table public.milling_runs (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  farmer_id uuid references public.farmers,
  paddy_kg numeric(10,1) not null check (paddy_kg > 0 and paddy_kg <= 200000),
  rice_kg numeric(10,1) not null check (rice_kg > 0),
  broken_kg numeric(10,1) not null default 0 check (broken_kg >= 0),
  bran_kg numeric(10,1) not null default 0 check (bran_kg >= 0),
  husk_kg numeric(10,1) not null default 0 check (husk_kg >= 0),
  head_rice_pct numeric(4,1) check (head_rice_pct between 0 and 100),
  broken_pct numeric(4,1) check (broken_pct between 0 and 100),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  check (rice_kg + broken_kg + bran_kg + husk_kg <= paddy_kg)
);

-- What a buyer ordered. Left to deliver = ordered - sold against it.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  buyer_id uuid not null references public.buyers,
  item text not null default 'rice' check (item in ('rice', 'broken', 'bran', 'husk')),
  kg numeric(10,1) not null check (kg > 0 and kg <= 2000000),
  price_per_kg integer check (price_per_kg is null or price_per_kg between 1 and 100000),
  due_on date,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  buyer_id uuid not null references public.buyers,
  item text not null default 'rice' check (item in ('rice', 'broken', 'bran', 'husk')),
  kg numeric(10,1) not null check (kg > 0 and kg <= 200000),
  price_per_kg integer not null check (price_per_kg between 1 and 100000),
  total_rp bigint generated always as (round(kg * price_per_kg)) stored,
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  order_id uuid references public.orders,
  paid_at timestamptz -- filled in by the database only
);

-- Opening stock and stock counts. kg can be + or -.
create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  item text not null check (item in ('paddy', 'rice', 'broken', 'bran', 'husk')),
  kg numeric(10,1) not null check (kg <> 0),
  note text constraint adj_note_len check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);

-- Money spent at a mill. approved_at empty = waits for the owner.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  kind text not null check (kind in ('diesel', 'electricity', 'wages', 'repair', 'transport', 'other')),
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 100000000000),
  spent_on date not null default current_date,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid
);

-- Cash lent to a farmer (give) or paid back in cash (repay). A farmer still owes
-- what was given - repaid in cash - kept back on their purchases (advance_rp).
create table public.advances (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  farmer_id uuid not null references public.farmers,
  mill_id uuid references public.mills on delete set null, -- where the cash changed hands
  kind text not null default 'give' check (kind in ('give', 'repay')),
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 10000000000),
  given_on date not null default current_date,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid
);

-- The cash box, counted once a day. What should be in it is worked out by the database (file 7).
create table public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  counted_rp bigint not null check (counted_rp between 0 and 1000000000000),
  expected_rp bigint,
  since timestamptz, -- the count before this one
  parts jsonb,       -- what went in and out since then
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Photos of the scale, one per purchase: "<mill id>/<purchase id>.jpg". The row decides who may see
-- the photo. The picture itself is in data, or data is empty when it is kept in file storage.
create table public.scale_photos (
  path text primary key,
  data bytea
    constraint scale_photos_size check (octet_length(data) <= 400000)
    constraint scale_photos_jpeg check (substr(data, 1, 3) = '\xffd8ff'), -- every JPEG starts like this
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);

-- Hidden control and text-direction characters can make a name look like someone else's.
do $$
declare c record;
begin
  for c in select * from (values
    ('organizations', 'name'), ('mills', 'name'), ('farmers', 'name'), ('farmers', 'village'),
    ('buyers', 'name'), ('gate_visits', 'plate'), ('machines', 'name'), ('stock_adjustments', 'note')
  ) as v(tbl, col) loop
    execute format('alter table public.%I add constraint %I check (%I is null or %I !~ %L)',
      c.tbl, c.tbl || '_' || c.col || '_clean', c.col, c.col, '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]');
  end loop;
end $$;

-- ---------------------------------------------------------------- quick look-ups

create index on public.gate_visits (mill_id, arrived_at);
create index on public.paddy_purchases (mill_id, created_at);
create index on public.milling_runs (mill_id, created_at);
create index on public.sales (mill_id, created_at);
create index on public.stock_adjustments (mill_id);
create index on public.expenses (mill_id, spent_on);
create index on public.advances (org_id, farmer_id);
create index on public.orders (mill_id);
create index on public.sales (order_id) where order_id is not null;
create index sales_mill_created on public.sales (mill_id, created_at) where deleted_at is null; -- sales per month
create index cash_counts_mill_created on public.cash_counts (mill_id, created_at);

-- what changed since a phone last looked
create index gate_visits_mill_updated on public.gate_visits (mill_id, updated_at);
create index paddy_purchases_mill_updated on public.paddy_purchases (mill_id, updated_at);
create index milling_runs_mill_updated on public.milling_runs (mill_id, updated_at);
create index sales_mill_updated on public.sales (mill_id, updated_at);
create index expenses_mill_updated on public.expenses (mill_id, updated_at);
create index advances_org_updated on public.advances (org_id, updated_at);
create index orders_mill_updated on public.orders (mill_id, updated_at);
create index cash_counts_mill_updated on public.cash_counts (mill_id, updated_at);

-- what farmers still owe on advances
create index advances_farmer on public.advances (farmer_id) where deleted_at is null;
create index buys_advance_taken on public.paddy_purchases (farmer_id) include (advance_rp) where advance_rp > 0 and deleted_at is null;

-- what should be in the cash box
create index buys_paid_at on public.paddy_purchases (mill_id, paid_at) where paid_at is not null;
create index sales_paid_at on public.sales (mill_id, paid_at) where paid_at is not null;
create index expenses_approved_at on public.expenses (mill_id, approved_at);
create index advances_mill_approved_at on public.advances (mill_id, approved_at) where mill_id is not null;
