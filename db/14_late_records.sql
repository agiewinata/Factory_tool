-- File 14: a record that was written with no signal keeps its own time, and the limits in one list.

-- When it reached the server. More than an hour after created_at: it waited on a phone, or it was entered later.
-- Old records stay empty, because nobody knows it of them.
alter table public.paddy_purchases add column sent_at timestamptz;
alter table public.milling_runs add column sent_at timestamptz;
alter table public.sales add column sent_at timestamptz;

create function public.stamp_sent() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.sent_at := now();
  return new;
end $$;
create trigger sent before insert on public.paddy_purchases for each row execute function public.stamp_sent();
create trigger sent before insert on public.milling_runs for each row execute function public.stamp_sent();
create trigger sent before insert on public.sales for each row execute function public.stamp_sent();

-- The same as in file 5, with one change: not only a truck, but every record of the staff may be up to two weeks old when it
-- arrives. The phone kept it until there was signal, and sent_at shows how late it came.
create or replace function public.guard_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  boss boolean;
  t timestamptz;
  d date;
begin
  if not public.from_app() then return new; end if;
  boss := public.has_mill_role(new.mill_id, '{owner,manager}');

  foreach t in array array_remove(array[(n ->> 'created_at')::timestamptz, (n ->> 'arrived_at')::timestamptz], null) loop
    if t > now() + interval '10 minutes' then
      raise exception 'Tanggal tidak boleh di masa depan.' using errcode = 'P0001';
    end if;
    if t < now() - (case when boss then interval '400 days' else interval '14 days' end) then
      raise exception 'Catatan lama hanya bisa dimasukkan pemilik atau manajer.' using errcode = '42501';
    end if;
  end loop;

  -- The day of an expense or advance. +1 day: in Jakarta it can already be tomorrow.
  foreach d in array array_remove(array[(n ->> 'spent_on')::date, (n ->> 'given_on')::date], null) loop
    if d > current_date + 1 then
      raise exception 'Tanggal tidak boleh di masa depan.' using errcode = 'P0001';
    end if;
    if d < current_date - (case when boss then 400 else 45 end) then
      raise exception 'Catatan lama hanya bisa dimasukkan pemilik atau manajer.' using errcode = '42501';
    end if;
  end loop;

  if (n ->> 'paid')::boolean then
    if tg_table_name = 'paddy_purchases' and not boss then
      raise exception 'Hanya pemilik atau manajer yang bisa mencatat pembayaran ke petani.' using errcode = '42501';
    elsif tg_table_name = 'sales' and not public.has_mill_role(new.mill_id, '{owner,manager,accountant}') then
      raise exception 'Tidak boleh mencatat penjualan sebagai lunas.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- The same limits as in file 6, now one line each. Counted per company or per mill, with a lock, so two requests at the same
-- moment cannot both slip under it. "app": only for people using the app, not for the database owner.
create or replace function public.limit_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today constant text := $sql$updated_at > now() - interval '24 hours'$sql$;
  v_per uuid;
  r record;
  n int;
begin
  select * into r from (values
    -- table          per        which rows count                              most  app    what to say
    ('mills',         'org_id',  'true',                                       50,  false, 'Batas 50 pabrik per perusahaan.'),
    ('memberships',   'org_id',  'true',                                       200, false, 'Batas 200 orang per perusahaan.'),
    ('permits',       'org_id',  'deleted_at is null',                         300, false, 'Batas 300 izin per perusahaan.'),
    ('machines',      'mill_id', 'true',                                       100, false, 'Batas 100 mesin per pabrik.'),
    ('orders',        'mill_id', 'closed_at is null and deleted_at is null',   500, false, 'Batas 500 pesanan terbuka per pabrik.'),
    ('expenses',      'mill_id', today,                                        300, true,  'Terlalu banyak pengeluaran dalam 24 jam. Coba lagi besok.'),
    ('advances',      'mill_id', today,                                        500, true,  'Terlalu banyak kasbon dalam 24 jam. Coba lagi besok.'),
    ('cash_counts',   'mill_id', today,                                        50,  true,  'Terlalu banyak hitungan kas dalam 24 jam.'),
    ('notices',       'mill_id', today,                                        200, true,  'Terlalu banyak laporan dan peringatan dalam 24 jam. Coba lagi besok.'),
    ('files',         'org_id',  'deleted_at is null',                         1000, true, 'Batas 1.000 dokumen dan foto per perusahaan.')
  ) as v(tbl, per, which, most, app, message) where tbl = tg_table_name;
  if r.app and current_setting('role', true) is distinct from 'app_user' then return new; end if;
  v_per := (to_jsonb(new) ->> r.per)::uuid;
  perform pg_advisory_xact_lock(hashtext(tg_table_name || ':' || v_per));
  execute format('select count(*) from public.%I where %I = $1 and %s', r.tbl, r.per, r.which) into n using v_per;
  if n >= r.most then raise exception '%', r.message using errcode = 'P0001'; end if;
  return new;
end $$;
