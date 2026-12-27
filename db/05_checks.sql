-- File 5: checks on every new or changed record. File 10 says which check runs on which table.
-- These hold for people using the app. The owner of the database (Neon's SQL editor) can do more.

-- True when the change comes from a person using the app.
-- Inside a "security definer" function this is always false; those read current_setting('role') instead.
create function public.from_app() returns boolean
language sql stable set search_path = '' as $$ select current_user = 'app_user' $$;
grant execute on function public.from_app() to app_user;

-- ---------------------------------------------------------------- stamps

-- Nobody can claim someone else wrote a record.
create function public.stamp_created_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by := auth.uid();
  return new;
end $$;

-- The change time is the server's, so phones can ask "what changed since I last looked?".
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- changing a record

-- Money and stock records are only hidden or marked paid. The numbers never change:
-- a mistake is hidden and written down again.
create function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  skip text[] := array['deleted_at', 'paid', 'updated_at', 'net_kg', 'total_rp', 'paid_at', 'pay_ok_at', 'pay_ok_by', 'approved_at', 'approved_by'];
  o jsonb := to_jsonb(old) - skip;
  n jsonb := to_jsonb(new) - skip;
begin
  -- a mill removed for good (outside the app) clears advances.mill_id by itself
  if tg_table_name = 'advances' and current_user <> 'app_user' and new.mill_id is null then
    o := o - 'mill_id'; n := n - 'mill_id';
  end if;
  if o is distinct from n then
    raise exception 'Catatan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Who wrote it, when, and which company or mill it belongs to never change, on any table.
-- After that, each table lets each role change only what its job needs.
create function public.guard_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  foreach k in array array['id', 'org_id', 'mill_id', 'created_by', 'created_at'] loop
    if o ? k and (o -> k) is distinct from (n -> k) then
      -- a mill removed for good (outside the app) clears advances.mill_id by itself
      continue when tg_table_name = 'advances' and k = 'mill_id' and (n ->> 'mill_id') is null and not public.from_app();
      raise exception 'Bagian ini tidak bisa diubah (%).', k using errcode = 'P0001';
    end if;
  end loop;
  if not public.from_app() then return new; end if;

  if tg_table_name = 'gate_visits' then
    -- A truck is closed when weighed, or removed. Nothing else.
    if (o - 'done_at' - 'deleted_at' - 'updated_at') is distinct from (n - 'done_at' - 'deleted_at' - 'updated_at') then
      raise exception 'Data truk tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'machines' then
    -- The operator only marks a machine serviced.
    if not public.has_mill_role(old.mill_id, '{owner,manager}')
       and (o - 'last_service_on') is distinct from (n - 'last_service_on') then
      raise exception 'Hanya pemilik atau manajer yang bisa mengubah mesin.' using errcode = '42501';
    end if;
  elsif tg_table_name in ('paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments', 'expenses') then
    -- Only owners and managers hide these (the accountant only marks a sale paid).
    if new.deleted_at is distinct from old.deleted_at
       and not public.has_mill_role(old.mill_id, '{owner,manager}') then
      raise exception 'Hanya pemilik atau manajer yang bisa menghapus catatan ini.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'cash_counts' then
    if new.deleted_at is distinct from old.deleted_at and not public.has_mill_role(old.mill_id, '{owner}') then
      raise exception 'Hanya pemilik yang bisa menghapus hitungan kas.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'orders' then
    -- An order is closed or removed, and never opened again.
    if (o - 'closed_at' - 'deleted_at' - 'updated_at') is distinct from (n - 'closed_at' - 'deleted_at' - 'updated_at') then
      raise exception 'Pesanan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
    end if;
    if old.closed_at is not null and new.closed_at is distinct from old.closed_at then
      raise exception 'Pesanan sudah ditutup.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'mills' then
    if new.need_photo is distinct from old.need_photo and not public.is_org_owner(old.org_id) then
      raise exception 'Hanya pemilik yang bisa mengubah ini.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- adding a record

-- Honest dates and payments on new records:
--   * never in the future; only owners and managers enter old records, up to about a year back;
--   * a truck written down with no signal may be up to two weeks old when it finally arrives;
--   * the accountant may enter expenses of the last 45 days (last month's electricity bill);
--   * writing something down as already paid needs the right to pay.
create function public.guard_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  boss boolean;
  t timestamptz;
  d date;
begin
  if not public.from_app() then return new; end if;
  boss := case when tg_table_name = 'advances'
    then public.has_org_role((n ->> 'org_id')::uuid, '{owner,manager}')
    else public.has_mill_role((n ->> 'mill_id')::uuid, '{owner,manager}') end;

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

  -- The day of an expense or advance. +1 day: in Jakarta it can already be tomorrow.
  foreach d in array array[(n ->> 'spent_on')::date, (n ->> 'given_on')::date] loop
    continue when d is null;
    if d > current_date + 1 then
      raise exception 'Tanggal tidak boleh di masa depan.' using errcode = 'P0001';
    end if;
    if d < current_date - 400 or (not boss and d < current_date - 45) then
      raise exception 'Catatan lama hanya bisa dimasukkan pemilik atau manajer.' using errcode = '42501';
    end if;
  end loop;

  if coalesce((n ->> 'paid')::boolean, false) then
    if tg_table_name = 'paddy_purchases' and not boss then
      raise exception 'Hanya pemilik atau manajer yang bisa mencatat pembayaran ke petani.' using errcode = '42501';
    elsif tg_table_name = 'sales' and not public.has_mill_role((n ->> 'mill_id')::uuid, '{owner,manager,accountant}') then
      raise exception 'Tidak boleh mencatat penjualan sebagai lunas.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create function public.guard_service_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- +1 day: in Jakarta it can already be tomorrow while the server's clock says today.
  if new.last_service_on > current_date + 1 then
    raise exception 'Tanggal servis tidak boleh di masa depan.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create function public.order_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.from_app() and new.due_on is not null
     and (new.due_on < current_date - 60 or new.due_on > current_date + 730) then
    raise exception 'Tanggal kirim harus antara 60 hari lalu dan 2 tahun lagi.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- records that point at each other

-- Farmers, buyers, trucks, mills and orders must belong to the same company (and mill, and buyer).
create function public.check_links() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  v_org uuid := coalesce((j ->> 'org_id')::uuid, (select org_id from public.mills where id = (j ->> 'mill_id')::uuid));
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
     and not exists (select 1 from public.gate_visits g where g.id = (j ->> 'gate_visit_id')::uuid and g.mill_id = (j ->> 'mill_id')::uuid) then
    raise exception 'Truk tidak ditemukan di pabrik ini.' using errcode = 'P0001';
  end if;
  if tg_table_name = 'advances' and (j ->> 'mill_id') is not null
     and not exists (select 1 from public.mills m where m.id = (j ->> 'mill_id')::uuid and m.org_id = v_org) then
    raise exception 'Pabrik tidak ditemukan di perusahaan ini.' using errcode = 'P0001';
  end if;
  if j ? 'order_id' and (j ->> 'order_id') is not null
     and not exists (select 1 from public.orders o where o.id = (j ->> 'order_id')::uuid
       and o.mill_id = (j ->> 'mill_id')::uuid and o.buyer_id = (j ->> 'buyer_id')::uuid and o.item = (j ->> 'item')) then
    raise exception 'Pesanan tidak cocok dengan pembeli, barang atau pabrik ini.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- A sale written with no signal for an order that was removed meanwhile keeps the sale and drops the
-- link, so no sale is ever lost. Runs before check_links.
create function public.drop_gone_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.order_id is not null and exists (select 1 from public.orders o where o.id = new.order_id and o.mill_id = new.mill_id and o.deleted_at is not null) then
    new.order_id := null;
  end if;
  return new;
end $$;

-- A permit's mill must be a mill of the same company.
create function public.check_permit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.mill_id is not null and not exists (select 1 from public.mills m where m.id = new.mill_id and m.org_id = new.org_id) then
    raise exception 'Pabrik tidak ditemukan.' using errcode = '23503';
  end if;
  if current_setting('role', true) = 'app_user' then
    new.created_at := now(); -- the server's time, so nobody can backdate one
  end if;
  return new;
end $$;
