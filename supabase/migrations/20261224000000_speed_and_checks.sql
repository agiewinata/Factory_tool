-- Giling, phase 1, second step: faster access rules, change times for quick syncing,
-- and checks that records only point at the same company's farmers, buyers and trucks.
-- Safe to run on a database that already has the first file.

-- ---------------------------------------------------------------- faster access rules

-- The rules used to ask "may I see this mill?" once for every row. These functions answer
-- "which mills (or companies) may I see?" once per request, which Postgres then reuses.
create or replace function public.my_org_ids(p_roles public.role_t[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.org_id from public.memberships m
  where m.email = public.my_email() and m.role = any (p_roles)
$$;

create or replace function public.my_mill_ids(p_roles public.role_t[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct mi.id from public.mills mi
  join public.memberships m on m.org_id = mi.org_id
  where m.email = public.my_email()
    and (m.mill_id is null or m.mill_id = mi.id)
    and m.role = any (p_roles)
$$;

revoke execute on function public.my_org_ids(public.role_t[]) from public, anon;
revoke execute on function public.my_mill_ids(public.role_t[]) from public, anon;
grant execute on function public.my_org_ids(public.role_t[]) to authenticated;
grant execute on function public.my_mill_ids(public.role_t[]) to authenticated;

do $$
declare
  all_roles text := 'enum_range(null::public.role_t)';
  p record;
begin
  -- Rewrite each mill-level rule from has_mill_role(mill_id, X) to mill_id in (select my_mill_ids(X)).
  for p in
    select * from (values
      ('gate_read', 'gate_visits', 'select', '{owner,manager,clerk,accountant,viewer}'),
      ('gate_add', 'gate_visits', 'insert', '{owner,manager,clerk}'),
      ('gate_edit', 'gate_visits', 'update', '{owner,manager,clerk}'),
      ('buy_read', 'paddy_purchases', 'select', '{owner,manager,clerk,accountant,viewer}'),
      ('buy_add', 'paddy_purchases', 'insert', '{owner,manager,clerk}'),
      ('buy_edit', 'paddy_purchases', 'update', '{owner,manager}'),
      ('run_read', 'milling_runs', 'select', '{owner,manager,operator,accountant,viewer}'),
      ('run_add', 'milling_runs', 'insert', '{owner,manager,operator}'),
      ('run_edit', 'milling_runs', 'update', '{owner,manager}'),
      ('sale_read', 'sales', 'select', '{owner,manager,accountant,viewer}'),
      ('sale_add', 'sales', 'insert', '{owner,manager}'),
      ('sale_edit', 'sales', 'update', '{owner,manager,accountant}'),
      ('adj_read', 'stock_adjustments', 'select', '{owner,manager,operator,accountant,viewer}'),
      ('adj_add', 'stock_adjustments', 'insert', '{owner,manager}'),
      ('adj_edit', 'stock_adjustments', 'update', '{owner,manager}'),
      ('mach_read', 'machines', 'select', 'ALL'),
      ('mach_add', 'machines', 'insert', '{owner,manager}'),
      ('mach_edit', 'machines', 'update', '{owner,manager,operator}')
    ) as v(name, tbl, cmd, roles)
  loop
    execute format('drop policy if exists %I on public.%I', p.name, p.tbl);
    declare
      r text := case when p.roles = 'ALL' then all_roles else quote_literal(p.roles) || '::public.role_t[]' end;
      cond text := format('mill_id in (select public.my_mill_ids(%s))', r);
    begin
      if p.cmd = 'select' then
        execute format('create policy %I on public.%I for select to authenticated using (%s)', p.name, p.tbl, cond);
      elsif p.cmd = 'insert' then
        execute format('create policy %I on public.%I for insert to authenticated with check (%s)', p.name, p.tbl, cond);
      else
        execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', p.name, p.tbl, cond, cond);
      end if;
    end;
  end loop;

  -- Company-level rules: has_org_role(org_id, X) becomes org_id in (select my_org_ids(X)).
  for p in
    select * from (values
      ('farmer_read', 'farmers', 'select', 'ALL'),
      ('farmer_add', 'farmers', 'insert', '{owner,manager,clerk,operator}'),
      ('farmer_edit', 'farmers', 'update', '{owner,manager}'),
      ('buyer_read', 'buyers', 'select', '{owner,manager,accountant,viewer}'),
      ('buyer_add', 'buyers', 'insert', '{owner,manager}'),
      ('buyer_edit', 'buyers', 'update', '{owner,manager}'),
      ('tax_read', 'tax_settings', 'select', '{owner,manager,accountant,viewer}'),
      ('tax_edit', 'tax_settings', 'update', '{owner,accountant}')
    ) as v(name, tbl, cmd, roles)
  loop
    execute format('drop policy if exists %I on public.%I', p.name, p.tbl);
    declare
      r text := case when p.roles = 'ALL' then all_roles else quote_literal(p.roles) || '::public.role_t[]' end;
      cond text := format('org_id in (select public.my_org_ids(%s))', r);
    begin
      if p.cmd = 'select' then
        execute format('create policy %I on public.%I for select to authenticated using (%s)', p.name, p.tbl, cond);
      elsif p.cmd = 'insert' then
        execute format('create policy %I on public.%I for insert to authenticated with check (%s)', p.name, p.tbl, cond);
      else
        execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', p.name, p.tbl, cond, cond);
      end if;
    end;
  end loop;
end $$;

drop policy if exists org_read on public.organizations;
create policy org_read on public.organizations for select to authenticated
  using (id in (select public.my_org_ids(enum_range(null::public.role_t))));

-- ---------------------------------------------------------------- change times

-- updated_at moves whenever a record is added, hidden or marked paid, so the app
-- only has to download what changed since it last looked.
do $$
declare t text;
begin
  foreach t in array array['gate_visits', 'paddy_purchases', 'milling_runs', 'sales'] loop
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('create index if not exists %I on public.%I (mill_id, updated_at)', t || '_mill_updated', t);
  end loop;
end $$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['gate_visits', 'paddy_purchases', 'milling_runs', 'sales'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    -- named "z_touch" so it runs after the "locked" check
    execute format('drop trigger if exists z_touch on public.%I', t);
    execute format('create trigger z_touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- The locked-record rule now also ignores updated_at.
create or replace function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old) - 'deleted_at' - 'paid' - 'updated_at' - 'net_kg' - 'total_rp'; -- generated columns are not filled in yet here
  n jsonb := to_jsonb(new) - 'deleted_at' - 'paid' - 'updated_at' - 'net_kg' - 'total_rp';
begin
  if o is distinct from n then
    raise exception 'Catatan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- same-company checks

-- A record can only point at a farmer, buyer or truck of the same company and mill.
create or replace function public.check_links() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := (select org_id from public.mills where id = new.mill_id);
  j jsonb := to_jsonb(new);
begin
  if j ? 'farmer_id' and (j ->> 'farmer_id') is not null
     and not exists (select 1 from public.farmers f where f.id = (j ->> 'farmer_id')::uuid and f.org_id = v_org) then
    raise exception 'Petani tidak ditemukan di perusahaan ini.' using errcode = 'P0001';
  end if;
  if j ? 'buyer_id' and (j ->> 'buyer_id') is not null
     and not exists (select 1 from public.buyers b where b.id = (j ->> 'buyer_id')::uuid and b.org_id = v_org) then
    raise exception 'Pembeli tidak ditemukan di perusahaan ini.' using errcode = 'P0001';
  end if;
  if j ? 'gate_visit_id' and (j ->> 'gate_visit_id') is not null
     and not exists (select 1 from public.gate_visits g where g.id = (j ->> 'gate_visit_id')::uuid and g.mill_id = new.mill_id) then
    raise exception 'Truk tidak ditemukan di pabrik ini.' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['gate_visits', 'paddy_purchases', 'milling_runs', 'sales'] loop
    execute format('drop trigger if exists links on public.%I', t);
    execute format('create trigger links before insert on public.%I for each row execute function public.check_links()', t);
  end loop;
end $$;
