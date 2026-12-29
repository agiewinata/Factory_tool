-- File 2: the company, its mills, its people and its papers.
-- Money is whole rupiah, weight is kg, times are UTC (the app shows Jakarta time).
-- deleted_at: records are hidden, never deleted for good.

create type public.role_t as enum ('owner', 'manager', 'clerk', 'operator', 'accountant', 'viewer');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  approve_over_rp bigint constraint org_approve_over -- above this the owner must say yes; empty = off
    check (approve_over_rp is null or approve_over_rp between 1 and 100000000000)
);

create table public.mills (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  capacity_t_day numeric(8,1) not null default 50 check (capacity_t_day > 0),
  milling_cost_per_kg integer not null default 450 check (milling_cost_per_kg >= 0),
  byproduct_per_kg integer not null default 300 check (byproduct_per_kg >= 0),
  hpp_per_kg integer not null default 6500 check (hpp_per_kg > 0),
  het_per_kg integer not null default 13500 check (het_per_kg > 0),
  lat numeric(8,5) check (lat between -90 and 90),
  lon numeric(8,5) check (lon between -180 and 180),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  need_photo boolean not null default false -- every purchase must have a photo of the scale
);
create index on public.mills (org_id);

-- A person belongs to a company by their (confirmed) login email.
-- mill_id empty = all mills of the company.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%')
    constraint memberships_email_len check (length(email) <= 254),
  mill_id uuid references public.mills on delete cascade,
  role public.role_t not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique nulls not distinct (org_id, email, mill_id),
  check (role <> 'owner' or mill_id is null)
);
create index on public.memberships (email);

create table public.farmers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  village text constraint farmers_village_len check (village is null or length(village) <= 80),
  phone text constraint farmers_phone_len check (phone is null or length(phone) <= 30),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index on public.farmers (org_id);

create table public.buyers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  kind text not null default 'shop' check (kind in ('shop', 'distributor', 'bulog', 'other')),
  phone text constraint buyers_phone_len check (phone is null or length(phone) <= 30),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index on public.buyers (org_id);

create table public.machines (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  service_every_days integer not null default 30 check (service_every_days between 1 and 3650),
  last_service_on date not null default current_date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index on public.machines (mill_id);

-- What kind of business it is, which tax rule it uses, and the monthly tax amounts someone types in.
create table public.tax_settings (
  org_id uuid primary key references public.organizations on delete cascade,
  pph25_monthly bigint not null default 0 check (pph25_monthly >= 0),
  pph21_monthly bigint not null default 0 check (pph21_monthly >= 0),
  pph23_monthly bigint not null default 0 check (pph23_monthly >= 0),
  updated_at timestamptz not null default now(),
  entity text not null default 'person'
    constraint tax_entity check (entity in ('person', 'pt_one', 'koperasi', 'cv', 'firma', 'pt')),
  regime text not null default 'final05' constraint tax_regime check (regime in ('final05', 'normal')),
  registered_on date constraint tax_registered
    check (registered_on is null or registered_on between date '1950-01-01' and date '2100-01-01'),
  prior_year int,
  prior_turnover_rp bigint not null default 0, -- sales of this year from before the app was used
  constraint tax_prior check (prior_turnover_rp between 0 and 1000000000000 and (prior_year is null or prior_year between 2000 and 2100)),
  constraint tax_monthly_max check (pph25_monthly <= 100000000000 and pph21_monthly <= 100000000000 and pph23_monthly <= 100000000000)
);

-- Permits and licences (NIB, environment papers, scale check, halal, BPJS...) with their end date.
-- Never edited: a renewal is a new row, the old one is hidden.
create table public.permits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  mill_id uuid references public.mills on delete cascade, -- empty: the whole company
  kind text not null default 'other'
    check (kind in ('nib', 'standard', 'env', 'building', 'scale', 'halal', 'food', 'bpjs', 'k3', 'land', 'other')),
  name text not null check (length(name) between 1 and 80 and name !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]'),
  number text check (number is null or (length(number) <= 60 and number !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  issued_on date check (issued_on is null or issued_on between date '1950-01-01' and date '2100-01-01'),
  expires_on date check (expires_on is null or expires_on between date '1950-01-01' and date '2100-01-01'),
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint permit_dates check (issued_on is null or expires_on is null or expires_on >= issued_on)
);
create index permits_org_updated on public.permits (org_id, updated_at);
create index permits_mill on public.permits (mill_id) where mill_id is not null;

-- Every change to every record: who, what, when, old and new value. Written by the database itself (file 8).
create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  action text not null,
  before jsonb,
  after jsonb,
  user_id uuid default auth.uid(),
  at timestamptz not null default now(),
  org_id uuid
);
create index audit_org_at on public.audit_log (org_id, at desc);

-- One row of switches for the whole app. Only the database owner can change it (Neon's SQL editor).
create table public.app_settings (
  id boolean primary key default true check (id),
  anyone_can_create_company boolean not null default false
);
insert into public.app_settings (id) values (true);
