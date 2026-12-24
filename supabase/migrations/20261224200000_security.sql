-- Giling, security step. Closes the holes found when the app was attacked on purpose.
-- Safe to run on a database that already has the first two files.
--
--  1. People with no login get nothing at all, not even the list of tables.
--  2. Nothing can be deleted for good through the app, and the change history is out of reach.
--  3. Who wrote a record, when, and which company or mill it belongs to can never be changed.
--  4. Each role can only change what its job needs (the clerk closes trucks, the operator
--     marks machines serviced, the accountant marks sales paid, only owners and managers delete).
--  5. Staff cannot backdate or future-date records, or record a payment they may not make.
--  6. Limits on text size, companies, mills and staff, so one account cannot fill the database.
--  7. Only the first person, or an existing owner, can start a company (switch below).
--  8. Banned or deleted logins lose access at once.

-- ---------------------------------------------------------------- 1, 2: who may use what

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon, public;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon, public;

-- Signed-in people read and write through the rules only. They never empty or delete a table
-- (records are hidden instead), and the change history is not theirs to touch.
revoke truncate, references, trigger, delete on all tables in schema public from authenticated;
grant delete on public.memberships to authenticated; -- owners remove staff
revoke all on public.audit_log from authenticated;
revoke insert on public.organizations from authenticated; -- only through create_org()
revoke insert on public.tax_settings from authenticated; -- made with the company

-- Functions the rules call need EXECUTE for signed-in people; everything else is internal.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace
  loop
    if f.proname in ('create_org', 'my_email', 'has_org_role', 'has_mill_role', 'can_see_mill', 'is_org_owner', 'my_org_ids', 'my_mill_ids') then
      execute format('grant execute on function %s to authenticated', f.sig);
    else
      execute format('revoke execute on function %s from authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- 8: banned or deleted logins

create or replace function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
$$;

-- ---------------------------------------------------------------- 6: size limits

-- NOT VALID: checked for every new or changed row, old rows are left as they are.
alter table public.farmers add constraint farmers_village_len check (village is null or length(village) <= 80) not valid;
alter table public.farmers add constraint farmers_phone_len check (phone is null or length(phone) <= 30) not valid;
alter table public.buyers add constraint buyers_phone_len check (phone is null or length(phone) <= 30) not valid;
alter table public.stock_adjustments add constraint adj_note_len check (note is null or length(note) <= 200) not valid;
alter table public.memberships add constraint memberships_email_len check (length(email) <= 254) not valid;

-- Hidden control and text-direction characters can make a name look like someone else's.
do $$
declare
  bad text := '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]';
  c record;
begin
  for c in select * from (values
    ('organizations', 'name'), ('mills', 'name'), ('farmers', 'name'), ('farmers', 'village'),
    ('buyers', 'name'), ('gate_visits', 'plate'), ('machines', 'name'), ('stock_adjustments', 'note')
  ) as v(tbl, col) loop
    execute format('alter table public.%I add constraint %I check (%I is null or %I !~ %L) not valid',
      c.tbl, c.tbl || '_' || c.col || '_clean', c.col, c.col, bad);
  end loop;
end $$;

-- ---------------------------------------------------------------- 7: who may start a company

-- One row of switches for the whole app. Only the Supabase dashboard (SQL editor) can change it.
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  anyone_can_create_company boolean not null default false
);
insert into public.app_settings (id) values (true) on conflict do nothing;
alter table public.app_settings enable row level security; -- no rules: nobody reads or writes it through the app
revoke all on public.app_settings from anon, authenticated;

create or replace function public.create_org(p_name text, p_mill_name text, p_capacity numeric default 50)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text := public.my_email();
  v_org uuid;
  v_mill uuid;
begin
  if v_email is null then
    raise exception 'Masuk dulu dengan email yang sudah dikonfirmasi.' using errcode = '42501';
  end if;
  -- One at a time per person, so two quick taps cannot get past the limit.
  perform pg_advisory_xact_lock(hashtext('create_org:' || v_email));
  if not (
    (select anyone_can_create_company from public.app_settings where id)
    or not exists (select 1 from public.organizations)
    or exists (select 1 from public.memberships where email = v_email and role = 'owner')
  ) then
    raise exception 'Hanya pemilik yang bisa membuat perusahaan baru.' using errcode = 'P0001', hint = 'no_new_company';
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

-- ---------------------------------------------------------------- 6: how many of each

create or replace function public.limit_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n int;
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
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['mills', 'memberships', 'machines'] loop
    execute format('drop trigger if exists limits on public.%I', t);
    execute format('create trigger limits before insert on public.%I for each row execute function public.limit_rows()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- 3, 4: what may change

-- True when the change comes from a person using the app (not the dashboard or a server job).
create or replace function public.from_app() returns boolean
language sql stable set search_path = '' as $$ select current_user = 'authenticated' $$;

-- Who, when and where a record belongs never change, on any table.
create or replace function public.guard_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  foreach k in array array['id', 'org_id', 'mill_id', 'created_by', 'created_at'] loop
    if o ? k and (o -> k) is distinct from (n -> k) then
      raise exception 'Bagian ini tidak bisa diubah (%).', k using errcode = 'P0001';
    end if;
  end loop;
  if not public.from_app() then return new; end if;

  if tg_table_name = 'gate_visits' then
    -- A truck is closed when weighed, or removed by mistake. Nothing else is rewritten.
    if (o - 'done_at' - 'deleted_at' - 'updated_at') is distinct from (n - 'done_at' - 'deleted_at' - 'updated_at') then
      raise exception 'Data truk tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'machines' then
    -- The operator only marks a machine serviced. Owners and managers change the rest.
    if not public.has_mill_role(old.mill_id, '{owner,manager}')
       and (o - 'last_service_on') is distinct from (n - 'last_service_on') then
      raise exception 'Hanya pemilik atau manajer yang bisa mengubah mesin.' using errcode = '42501';
    end if;
  elsif tg_table_name in ('paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments') then
    -- Only owners and managers delete money and stock records (the accountant only marks paid).
    if new.deleted_at is distinct from old.deleted_at
       and not public.has_mill_role(old.mill_id, '{owner,manager}') then
      raise exception 'Hanya pemilik atau manajer yang bisa menghapus catatan ini.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 5: honest new records

create or replace function public.guard_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  boss boolean;
  t timestamptz;
begin
  if not public.from_app() then return new; end if;
  boss := public.has_mill_role(new.mill_id, '{owner,manager}');

  -- Dates: never in the future. Only owners and managers enter old records (up to about a year);
  -- everyone else records what is happening now. A truck written down with no signal may be
  -- up to two weeks old when it finally arrives.
  foreach t in array array[(n ->> 'created_at')::timestamptz, (n ->> 'arrived_at')::timestamptz] loop
    continue when t is null;
    if t > now() + interval '10 minutes' then
      raise exception 'Tanggal tidak boleh di masa depan.' using errcode = 'P0001';
    end if;
    if t < now() - interval '400 days'
       or (not boss and t < now() - case when tg_table_name = 'gate_visits' then interval '14 days' else interval '10 minutes' end) then
      raise exception 'Catatan lama hanya bisa dimasukkan pemilik atau manajer.' using errcode = '42501';
    end if;
  end loop;

  -- Recording a payment as already made needs the right to pay.
  if coalesce((n ->> 'paid')::boolean, false) then
    if tg_table_name = 'paddy_purchases' and not boss then
      raise exception 'Hanya pemilik atau manajer yang bisa mencatat pembayaran ke petani.' using errcode = '42501';
    elsif tg_table_name = 'sales' and not public.has_mill_role(new.mill_id, '{owner,manager,accountant}') then
      raise exception 'Tidak boleh mencatat penjualan sebagai lunas.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create or replace function public.guard_service_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- +1 day: in Jakarta it can already be tomorrow while the server's clock says today.
  if new.last_service_on > current_date + 1 then
    raise exception 'Tanggal servis tidak boleh di masa depan.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Links to farmers, buyers and trucks are checked on changes too, not only on new records.
do $$
declare t text;
begin
  foreach t in array array['organizations', 'mills', 'memberships', 'farmers', 'buyers', 'gate_visits',
    'paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments', 'machines', 'tax_settings'] loop
    execute format('drop trigger if exists guard on public.%I', t);
    execute format('create trigger guard before update on public.%I for each row execute function public.guard_update()', t);
  end loop;
  foreach t in array array['gate_visits', 'paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments'] loop
    execute format('drop trigger if exists guard_new on public.%I', t);
    execute format('create trigger guard_new before insert on public.%I for each row execute function public.guard_insert()', t);
  end loop;
  execute 'drop trigger if exists service_date on public.machines';
  execute 'create trigger service_date before insert or update on public.machines for each row execute function public.guard_service_date()';
  foreach t in array array['gate_visits', 'paddy_purchases', 'milling_runs', 'sales'] loop
    execute format('drop trigger if exists links on public.%I', t);
    execute format('create trigger links before insert or update on public.%I for each row execute function public.check_links()', t);
  end loop;
end $$;

-- The helper functions made above are internal too.
revoke execute on function public.from_app() from public, anon;
revoke execute on function public.guard_update() from public, anon, authenticated;
revoke execute on function public.guard_insert() from public, anon, authenticated;
revoke execute on function public.guard_service_date() from public, anon, authenticated;
revoke execute on function public.limit_rows() from public, anon, authenticated;
grant execute on function public.from_app() to authenticated;
