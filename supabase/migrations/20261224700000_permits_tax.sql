-- Giling: permits and tax help. Run after the first seven files.
--
--  permits          each permit or licence of the company or of one mill (NIB, environment papers,
--                   building approval, scale calibration, halal, BPJS and so on) with its end date.
--                   Like other records it is never edited: a renewal is a new record, the old one hidden.
--  tax_settings     what kind of business it is and which tax rule it uses, so the app can work out
--                   the 0.5% final income tax from the sales it records.
--  monthly_turnover sales per month (Jakarta time), this year and last, for the tax sums. Each person
--                   only sees the mills they may see.

-- ---------------------------------------------------------------- tax settings

alter table public.tax_settings add column if not exists entity text not null default 'person';
alter table public.tax_settings add column if not exists regime text not null default 'final05';
alter table public.tax_settings add column if not exists registered_on date;
alter table public.tax_settings add column if not exists prior_year int;
alter table public.tax_settings add column if not exists prior_turnover_rp bigint not null default 0;

alter table public.tax_settings drop constraint if exists tax_entity;
alter table public.tax_settings add constraint tax_entity
  check (entity in ('person', 'pt_one', 'koperasi', 'cv', 'firma', 'pt')) not valid;
alter table public.tax_settings drop constraint if exists tax_regime;
alter table public.tax_settings add constraint tax_regime check (regime in ('final05', 'normal')) not valid;
alter table public.tax_settings drop constraint if exists tax_registered;
alter table public.tax_settings add constraint tax_registered
  check (registered_on is null or registered_on between date '1950-01-01' and date '2100-01-01') not valid;
alter table public.tax_settings drop constraint if exists tax_prior;
alter table public.tax_settings add constraint tax_prior
  check (prior_turnover_rp between 0 and 1000000000000 and (prior_year is null or prior_year between 2000 and 2100)) not valid;
alter table public.tax_settings drop constraint if exists tax_monthly_max;
alter table public.tax_settings add constraint tax_monthly_max
  check (pph25_monthly <= 100000000000 and pph21_monthly <= 100000000000 and pph23_monthly <= 100000000000) not valid;

-- ---------------------------------------------------------------- permits

create table if not exists public.permits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  mill_id uuid references public.mills on delete cascade, -- null: the whole company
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
create index if not exists permits_org_updated on public.permits (org_id, updated_at);
create index if not exists permits_mill on public.permits (mill_id) where mill_id is not null;

alter table public.permits enable row level security;
revoke all on public.permits from anon, public;
revoke truncate, references, trigger, delete on public.permits from authenticated;
grant select, insert, update on public.permits to authenticated;

-- Read: owner, manager, accountant, viewer. Add and hide: owner and manager. A permit of one mill
-- only for those who may see that mill; a permit of the whole company for anyone of the company.
drop policy if exists permits_read on public.permits;
create policy permits_read on public.permits for select to authenticated
  using (org_id in (select public.my_org_ids('{owner,manager,accountant,viewer}'))
         and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}'))));
drop policy if exists permits_add on public.permits;
create policy permits_add on public.permits for insert to authenticated
  with check (org_id in (select public.my_org_ids('{owner,manager}'))
              and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager}'))));
drop policy if exists permits_edit on public.permits;
create policy permits_edit on public.permits for update to authenticated
  using (org_id in (select public.my_org_ids('{owner,manager}'))
         and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager}'))))
  with check (org_id in (select public.my_org_ids('{owner,manager}')));

-- A permit's mill must be a mill of the same company.
create or replace function public.check_permit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.mill_id is not null and not exists (select 1 from public.mills m where m.id = new.mill_id and m.org_id = new.org_id) then
    raise exception 'Pabrik tidak ditemukan.' using errcode = '23503';
  end if;
  if current_setting('role', true) = 'authenticated' then
    new.created_at := now(); -- the server's time, so nobody can backdate one
  end if;
  return new;
end $$;
revoke execute on function public.check_permit() from public, anon, authenticated;
drop trigger if exists links on public.permits;
create trigger links before insert on public.permits for each row execute function public.check_permit();

do $$
begin
  execute 'drop trigger if exists stamp on public.permits';
  execute 'create trigger stamp before insert on public.permits for each row execute function public.stamp_created_by()';
  execute 'drop trigger if exists guard on public.permits';
  execute 'create trigger guard before update on public.permits for each row execute function public.guard_update()';
  execute 'drop trigger if exists locked on public.permits';
  execute 'create trigger locked before update on public.permits for each row execute function public.only_hide_or_pay()';
  execute 'drop trigger if exists audit on public.permits';
  execute 'create trigger audit after insert or update or delete on public.permits for each row execute function public.write_audit()';
  execute 'drop trigger if exists z_touch on public.permits';
  execute 'create trigger z_touch before insert or update on public.permits for each row execute function public.touch_updated_at()';
  execute 'drop trigger if exists limits on public.permits';
  execute 'create trigger limits before insert on public.permits for each row execute function public.limit_rows()';
end $$;

-- Floods: 300 open permits per company.
create or replace function public.limit_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n int;
  app boolean := current_setting('role', true) = 'authenticated';
begin
  if tg_table_name = 'mills' then
    perform pg_advisory_xact_lock(hashtext('mills:' || new.org_id));
    select count(*) into n from public.mills where org_id = new.org_id;
    if n >= 50 then raise exception 'Batas 50 pabrik per perusahaan.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'memberships' then
    perform pg_advisory_xact_lock(hashtext('memberships:' || new.org_id));
    select count(*) into n from public.memberships where org_id = new.org_id;
    if n >= 200 then raise exception 'Batas 200 orang per perusahaan.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'machines' then
    perform pg_advisory_xact_lock(hashtext('machines:' || new.mill_id));
    select count(*) into n from public.machines where mill_id = new.mill_id;
    if n >= 100 then raise exception 'Batas 100 mesin per pabrik.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'orders' then
    perform pg_advisory_xact_lock(hashtext('orders:' || new.mill_id));
    select count(*) into n from public.orders where mill_id = new.mill_id and closed_at is null and deleted_at is null;
    if n >= 500 then raise exception 'Batas 500 pesanan terbuka per pabrik.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'expenses' and app then
    perform pg_advisory_xact_lock(hashtext('expenses:' || new.mill_id));
    select count(*) into n from public.expenses where mill_id = new.mill_id and updated_at > now() - interval '24 hours';
    if n >= 300 then raise exception 'Terlalu banyak pengeluaran dalam 24 jam. Coba lagi besok.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'advances' and app then
    perform pg_advisory_xact_lock(hashtext('advances:' || new.org_id));
    select count(*) into n from public.advances where org_id = new.org_id and updated_at > now() - interval '24 hours';
    if n >= 500 then raise exception 'Terlalu banyak kasbon dalam 24 jam. Coba lagi besok.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'cash_counts' and app then
    perform pg_advisory_xact_lock(hashtext('cashlimit:' || new.mill_id));
    select count(*) into n from public.cash_counts where mill_id = new.mill_id and updated_at > now() - interval '24 hours';
    if n >= 50 then raise exception 'Terlalu banyak hitungan kas dalam 24 jam.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'permits' then
    perform pg_advisory_xact_lock(hashtext('permits:' || new.org_id));
    select count(*) into n from public.permits where org_id = new.org_id and deleted_at is null;
    if n >= 300 then raise exception 'Batas 300 izin per perusahaan.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.limit_rows() from public, anon, authenticated;

-- ---------------------------------------------------------------- sales per month

create index if not exists sales_mill_created on public.sales (mill_id, created_at) where deleted_at is null;

-- Runs as its owner (so it can add up quickly) and filters itself to the mills whose sales this person may read.
create or replace view public.monthly_turnover with (security_barrier) as
select m.org_id,
       to_char(s.created_at at time zone 'Asia/Jakarta', 'YYYY-MM') as month,
       sum(s.total_rp)::bigint as total_rp,
       coalesce(sum(s.total_rp) filter (where s.item in ('bran', 'husk')), 0)::bigint as other_rp
from public.sales s
join public.mills m on m.id = s.mill_id
where s.deleted_at is null
  and s.mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}'))
  and s.created_at >= (date_trunc('year', now() at time zone 'Asia/Jakarta') - interval '1 year') at time zone 'Asia/Jakarta'
group by m.org_id, 2;
revoke all on public.monthly_turnover from anon, public;
grant select on public.monthly_turnover to authenticated;

notify pgrst, 'reload schema';
