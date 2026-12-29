-- File 6: how many of each, and starting a company.

-- Limits, so one account cannot fill the database. The lock makes two requests at the same moment wait
-- for each other, so they cannot both slip under a limit. Daily limits count by updated_at, which the
-- server sets, so a backdated record cannot get past them.
create function public.limit_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n int;
  app boolean := current_setting('role', true) = 'app_user';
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

-- Makes a company with its first mill and the usual machines, and makes you the owner. Only for the very
-- first person, someone who already owns a company, or anyone when app_settings says so.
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
grant execute on function public.create_org(text, text, numeric) to app_user;
