-- Giling, phase 1: one company, its mills, daily records.
-- Money is whole rupiah, weight is kg, times are UTC (the app shows Jakarta time).
-- Every table is protected by row-level security: the database itself decides
-- who sees and changes what, so a bug in the app cannot leak another company's data.

create type public.role_t as enum ('owner', 'manager', 'clerk', 'operator', 'accountant', 'viewer');

-- ---------------------------------------------------------------- tables

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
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
  deleted_at timestamptz
);

-- A person belongs to a company by their (confirmed) login email.
-- mill_id empty = all mills of the company.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  mill_id uuid references public.mills on delete cascade,
  role public.role_t not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique nulls not distinct (org_id, email, mill_id),
  check (role <> 'owner' or mill_id is null)
);

create table public.farmers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  village text,
  phone text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);

create table public.buyers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  kind text not null default 'shop' check (kind in ('shop', 'distributor', 'bulog', 'other')),
  phone text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);

create table public.gate_visits (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  plate text not null check (length(trim(plate)) between 1 and 20),
  farmer_id uuid references public.farmers,
  arrived_at timestamptz not null default now(),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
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
  deleted_at timestamptz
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
  check (rice_kg + broken_kg + bran_kg + husk_kg <= paddy_kg)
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
  deleted_at timestamptz
);

-- Opening stock and stock counts. kg can be + or -.
create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  item text not null check (item in ('paddy', 'rice', 'broken', 'bran', 'husk')),
  kg numeric(10,1) not null check (kg <> 0),
  note text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);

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

-- Monthly tax amounts the owner or accountant types in (rupiah).
create table public.tax_settings (
  org_id uuid primary key references public.organizations on delete cascade,
  pph25_monthly bigint not null default 0 check (pph25_monthly >= 0),
  pph21_monthly bigint not null default 0 check (pph21_monthly >= 0),
  pph23_monthly bigint not null default 0 check (pph23_monthly >= 0),
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  action text not null,
  before jsonb,
  after jsonb,
  user_id uuid default auth.uid(),
  at timestamptz not null default now()
);

create index on public.mills (org_id);
create index on public.memberships (email);
create index on public.farmers (org_id);
create index on public.buyers (org_id);
create index on public.gate_visits (mill_id, arrived_at);
create index on public.paddy_purchases (mill_id, created_at);
create index on public.milling_runs (mill_id, created_at);
create index on public.sales (mill_id, created_at);
create index on public.stock_adjustments (mill_id);
create index on public.machines (mill_id);

-- ---------------------------------------------------------------- who am I

-- The signed-in person's email, only once it is confirmed.
create function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

-- Does the signed-in person hold one of these roles in the company (any mill)?
create function public.has_org_role(p_org uuid, p_roles public.role_t[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.email = public.my_email() and m.role = any (p_roles)
  )
$$;

-- Does the signed-in person hold one of these roles for this mill?
create function public.has_mill_role(p_mill uuid, p_roles public.role_t[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mills mi
    join public.memberships m on m.org_id = mi.org_id
    where mi.id = p_mill and m.email = public.my_email()
      and (m.mill_id is null or m.mill_id = p_mill)
      and m.role = any (p_roles)
  )
$$;

-- Can the signed-in person see this mill? (Reads only memberships, so it also works
-- for a mill row that is being inserted in the same statement.)
create function public.can_see_mill(p_org uuid, p_mill uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.email = public.my_email()
      and (m.mill_id is null or m.mill_id = p_mill)
  )
$$;

create function public.is_org_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_org_role(p_org, array['owner']::public.role_t[])
$$;

-- ---------------------------------------------------------------- triggers

-- Nobody can claim someone else wrote a row.
create function public.stamp_created_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by := auth.uid();
  return new;
end $$;

-- Every change is written down: who, what, when, old and new value.
create function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (table_name, row_id, action, before, after)
  values (
    tg_table_name,
    coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'), (to_jsonb(new) ->> 'org_id'))::uuid,
    tg_op,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- Records may only be hidden (deleted_at) or marked paid; the numbers themselves never change.
create function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old) - 'deleted_at' - 'paid' - 'net_kg' - 'total_rp'; -- generated columns are not filled in yet here
  n jsonb := to_jsonb(new) - 'deleted_at' - 'paid' - 'net_kg' - 'total_rp';
begin
  if o is distinct from n then
    raise exception 'Catatan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations','mills','memberships','farmers','buyers','gate_visits',
    'paddy_purchases','milling_runs','sales','stock_adjustments','machines'] loop
    execute format('create trigger stamp before insert on public.%I for each row execute function public.stamp_created_by()', t);
  end loop;
  foreach t in array array['organizations','mills','memberships','farmers','buyers','gate_visits',
    'paddy_purchases','milling_runs','sales','stock_adjustments','machines','tax_settings'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
  end loop;
  foreach t in array array['paddy_purchases','milling_runs','sales','stock_adjustments'] loop
    execute format('create trigger locked before update on public.%I for each row execute function public.only_hide_or_pay()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- row-level security

alter table public.organizations enable row level security;
alter table public.mills enable row level security;
alter table public.memberships enable row level security;
alter table public.farmers enable row level security;
alter table public.buyers enable row level security;
alter table public.gate_visits enable row level security;
alter table public.paddy_purchases enable row level security;
alter table public.milling_runs enable row level security;
alter table public.sales enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.machines enable row level security;
alter table public.tax_settings enable row level security;
alter table public.audit_log enable row level security; -- no policies: read it in the Supabase dashboard

-- Companies: members read, owners rename. New companies only through create_org().
create policy org_read on public.organizations for select to authenticated
  using (public.has_org_role(id, enum_range(null::public.role_t)));
create policy org_edit on public.organizations for update to authenticated
  using (public.is_org_owner(id)) with check (public.is_org_owner(id));

-- Mills: members of that mill read; owners add and change.
create policy mill_read on public.mills for select to authenticated
  using (public.can_see_mill(org_id, id));
create policy mill_add on public.mills for insert to authenticated
  with check (public.is_org_owner(org_id));
create policy mill_edit on public.mills for update to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

-- Team: you see your own rows, owners see and manage everyone. An owner cannot remove themselves.
create policy member_read on public.memberships for select to authenticated
  using (email = public.my_email() or public.is_org_owner(org_id));
create policy member_add on public.memberships for insert to authenticated
  with check (public.is_org_owner(org_id)
    and (mill_id is null or exists (select 1 from public.mills mi where mi.id = mill_id and mi.org_id = memberships.org_id)));
create policy member_remove on public.memberships for delete to authenticated
  using (public.is_org_owner(org_id) and email <> public.my_email());

-- Farmers: everyone in the company reads; owner, manager, gate clerk and operator add.
create policy farmer_read on public.farmers for select to authenticated
  using (public.has_org_role(org_id, enum_range(null::public.role_t)));
create policy farmer_add on public.farmers for insert to authenticated
  with check (public.has_org_role(org_id, '{owner,manager,clerk,operator}'));
create policy farmer_edit on public.farmers for update to authenticated
  using (public.has_org_role(org_id, '{owner,manager}')) with check (public.has_org_role(org_id, '{owner,manager}'));

-- Buyers: hidden from the gate clerk and operator.
create policy buyer_read on public.buyers for select to authenticated
  using (public.has_org_role(org_id, '{owner,manager,accountant,viewer}'));
create policy buyer_add on public.buyers for insert to authenticated
  with check (public.has_org_role(org_id, '{owner,manager}'));
create policy buyer_edit on public.buyers for update to authenticated
  using (public.has_org_role(org_id, '{owner,manager}')) with check (public.has_org_role(org_id, '{owner,manager}'));

-- Trucks at the gate and paddy bought.
create policy gate_read on public.gate_visits for select to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,clerk,accountant,viewer}'));
create policy gate_add on public.gate_visits for insert to authenticated
  with check (public.has_mill_role(mill_id, '{owner,manager,clerk}'));
create policy gate_edit on public.gate_visits for update to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,clerk}')) with check (public.has_mill_role(mill_id, '{owner,manager,clerk}'));

create policy buy_read on public.paddy_purchases for select to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,clerk,accountant,viewer}'));
create policy buy_add on public.paddy_purchases for insert to authenticated
  with check (public.has_mill_role(mill_id, '{owner,manager,clerk}'));
create policy buy_edit on public.paddy_purchases for update to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager}')) with check (public.has_mill_role(mill_id, '{owner,manager}'));

-- Milling results: the gate clerk does not need them.
create policy run_read on public.milling_runs for select to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,operator,accountant,viewer}'));
create policy run_add on public.milling_runs for insert to authenticated
  with check (public.has_mill_role(mill_id, '{owner,manager,operator}'));
create policy run_edit on public.milling_runs for update to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager}')) with check (public.has_mill_role(mill_id, '{owner,manager}'));

-- Sales: money people only.
create policy sale_read on public.sales for select to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,accountant,viewer}'));
create policy sale_add on public.sales for insert to authenticated
  with check (public.has_mill_role(mill_id, '{owner,manager}'));
create policy sale_edit on public.sales for update to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,accountant}')) with check (public.has_mill_role(mill_id, '{owner,manager,accountant}'));

create policy adj_read on public.stock_adjustments for select to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,operator,accountant,viewer}'));
create policy adj_add on public.stock_adjustments for insert to authenticated
  with check (public.has_mill_role(mill_id, '{owner,manager}'));
create policy adj_edit on public.stock_adjustments for update to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager}')) with check (public.has_mill_role(mill_id, '{owner,manager}'));

create policy mach_read on public.machines for select to authenticated
  using (public.has_mill_role(mill_id, enum_range(null::public.role_t)));
create policy mach_add on public.machines for insert to authenticated
  with check (public.has_mill_role(mill_id, '{owner,manager}'));
create policy mach_edit on public.machines for update to authenticated
  using (public.has_mill_role(mill_id, '{owner,manager,operator}')) with check (public.has_mill_role(mill_id, '{owner,manager,operator}'));

create policy tax_read on public.tax_settings for select to authenticated
  using (public.has_org_role(org_id, '{owner,manager,accountant,viewer}'));
create policy tax_edit on public.tax_settings for update to authenticated
  using (public.has_org_role(org_id, '{owner,accountant}')) with check (public.has_org_role(org_id, '{owner,accountant}'));

-- ---------------------------------------------------------------- stock

-- Stock is never typed in: it is added up from what came in and went out.
create view public.mill_stock with (security_invoker = on) as
select mill_id, item, sum(kg)::numeric(12,1) as kg from (
  select mill_id, 'paddy' as item, net_kg as kg from public.paddy_purchases where deleted_at is null
  union all select mill_id, 'paddy', -paddy_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'rice', rice_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'broken', broken_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'bran', bran_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'husk', husk_kg from public.milling_runs where deleted_at is null
  union all select mill_id, item, -kg from public.sales where deleted_at is null
  union all select mill_id, item, kg from public.stock_adjustments where deleted_at is null
) moves group by mill_id, item;

-- ---------------------------------------------------------------- starting a company

-- Makes a company, its first mill, makes you the owner and adds the usual machines.
create function public.create_org(p_name text, p_mill_name text, p_capacity numeric default 50)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text := public.my_email();
  v_org uuid;
  v_mill uuid;
begin
  if v_email is null then
    raise exception 'Masuk dulu dengan email yang sudah dikonfirmasi.' using errcode = '42501';
  end if;
  if (select count(*) from public.memberships where email = v_email and role = 'owner') >= 5 then
    raise exception 'Batas 5 perusahaan per akun.' using errcode = 'P0001';
  end if;
  insert into public.organizations (name, created_by) values (trim(p_name), auth.uid()) returning id into v_org;
  insert into public.memberships (org_id, email, role, created_by) values (v_org, v_email, 'owner', auth.uid());
  insert into public.mills (org_id, name, capacity_t_day, created_by)
    values (v_org, trim(p_mill_name), coalesce(p_capacity, 50), auth.uid()) returning id into v_mill;
  insert into public.tax_settings (org_id) values (v_org);
  insert into public.machines (mill_id, name, service_every_days, created_by) values
    (v_mill, 'Pemecah kulit', 30, auth.uid()),
    (v_mill, 'Pemutih', 60, auth.uid()),
    (v_mill, 'Pengilap', 60, auth.uid()),
    (v_mill, 'Pemilah warna', 90, auth.uid());
  return v_org;
end $$;

revoke execute on function public.create_org(text, text, numeric) from public, anon;
grant execute on function public.create_org(text, text, numeric) to authenticated;
revoke execute on function public.my_email() from public, anon;
grant execute on function public.my_email() to authenticated;

-- Members of a company see each other's names on records? Phase 1 shows no names, so nothing more here.
