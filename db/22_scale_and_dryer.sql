-- File 22: weight straight from the scale, and what goes through the dryer.
--   devices       a scale or a dryer sensor that sends numbers by itself
--   device_keys   its key, scrambled. Nobody can read it back
--   readings      what it sent, with the time of the server
--   drying_loads  one load of wet paddy, and how it came out

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  kind text not null check (kind in ('scale', 'dryer')),
  name text not null check (length(trim(name)) between 1 and 60 and name !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]'),
  seen_at timestamptz, -- by the database: when it last sent something
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create table public.device_keys (
  device_id uuid primary key references public.devices on delete cascade,
  hash bytea not null unique
);
alter table public.device_keys enable row level security; -- and no rule: the app cannot see it at all

create table public.readings (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  device_id uuid not null references public.devices on delete cascade,
  at timestamptz not null default now(),
  kg numeric(8,1) check (kg between 0 and 100000),
  stable boolean,                                            -- the scale said the weight stands still
  temp_c numeric(4,1) check (temp_c between -20 and 200),    -- the hot air of a dryer
  water_pct numeric(4,1) check (water_pct between 0 and 50), -- the paddy in it
  used boolean not null default false,                       -- it is the weight of a record, and is kept with it
  check (num_nonnulls(kg, temp_c, water_pct) > 0)
);
create index on public.readings (device_id, at);

-- Only the owner connects something. The gate reads the scale, the operator the dryer.
call public.protect('devices', '{owner,manager,clerk,operator}', '{owner}', '{owner}', 50, false);
alter table public.readings enable row level security;
grant select on public.readings to app_user;
create policy readings_read on public.readings for select to app_user using (
  mill_id in (select public.my_mill_ids('{owner,manager}'))
  or kg is not null and mill_id in (select public.my_mill_ids('{clerk}'))
  or kg is null and mill_id in (select public.my_mill_ids('{operator}')));

-- A device is only taken off. Its name and kind stay what they were, and only the database says when it was last seen.
create function public.guard_device() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.seen_at := null;
  elsif public.from_app() and to_jsonb(old) - 'deleted_at' is distinct from to_jsonb(new) - 'deleted_at' or old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception 'Alat tidak bisa diubah. Hapus lalu hubungkan lagi.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger device before insert or update on public.devices for each row execute function public.guard_device();
drop trigger audit on public.devices; -- every number it sends moves seen_at: that is not history
create trigger audit after insert or update of deleted_at or delete on public.devices for each row execute function public.write_audit();

-- A new key for a device. It is shown once; after that only its scrambled form is known. An earlier key stops working.
create function public.new_device_key(p_device uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_key text := 'giling_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (select 1 from public.devices d where d.id = p_device and d.deleted_at is null and public.has_mill_role(d.mill_id, '{owner}')) then
    raise exception 'Hanya pemilik yang bisa menghubungkan alat.' using errcode = '42501';
  end if;
  insert into public.device_keys values (p_device, sha256(convert_to(v_key, 'UTF8'))) on conflict (device_id) do update set hash = excluded.hash;
  return v_key;
end $$;

-- What a device sends. The key says which device and mill it is, and the server's clock says when, so neither can be made up.
-- A scale may send twice a second, a dryer once in 20 seconds; what comes faster is left out. Old numbers nobody used are cleared away.
create function public.device_reading(p_key text, p_kg numeric, p_stable boolean, p_temp numeric, p_water numeric) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d record;
  v_scale boolean;
begin
  select dev.* into d from public.device_keys k join public.devices dev on dev.id = k.device_id
    where k.hash = sha256(convert_to(p_key, 'UTF8')) and dev.deleted_at is null for update of dev;
  if d.id is null then raise exception 'Kunci alat ini tidak dikenal.' using errcode = '42501'; end if;
  v_scale := d.kind = 'scale';
  if v_scale <> (p_kg is not null) or v_scale = (num_nonnulls(p_temp, p_water) > 0) then
    raise exception 'Angka ini tidak cocok dengan jenis alatnya.' using errcode = 'P0001';
  end if;
  if d.seen_at > clock_timestamp() - (case when v_scale then interval '400 milliseconds' else interval '20 seconds' end) then return false; end if;
  insert into public.readings (mill_id, device_id, at, kg, stable, temp_c, water_pct)
    values (d.mill_id, d.id, clock_timestamp(), p_kg, case when v_scale then coalesce(p_stable, false) end, p_temp, p_water);
  delete from public.readings where id in (select r.id from public.readings r
    where r.device_id = d.id and not r.used and r.at < now() - case when v_scale then interval '1 day' else interval '120 days' end order by r.at limit 20);
  update public.devices set seen_at = clock_timestamp() where id = d.id;
  return true;
end $$;
grant execute on function public.new_device_key(uuid), public.device_reading(text, numeric, boolean, numeric, numeric) to app_user;

-- ---------------------------------------------------------------- where a weight came from

do $$
declare t text;
begin
  foreach t in array array['paddy_purchases', 'toll_lots'] loop
    execute format('alter table public.%I add column reading_id uuid references public.readings, add column tare_id uuid references public.readings, ' -- with the load, and the empty truck
      'add column weighed text not null default ''typed'' check (weighed in (''typed'', ''scale''))', t);
    execute format('create unique index on public.%I (reading_id) where reading_id is not null and deleted_at is null', t);
  end loop;
end $$;

-- "From the scale" only when the number really is what the scale of this mill sent a moment before, and nobody used it yet.
-- Anything else is kept as a typed weight, so no purchase is ever lost, and the owner sees the difference.
create function public.check_weight() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  v_kg numeric := coalesce(j ->> 'gross_kg', j ->> 'paddy_kg')::numeric;
  v_mine uuid[] := '{}';
  v_sum numeric;
  n int;
begin
  if j ->> 'replaces' is not null then -- a record that is put right keeps the weight it was weighed with
    select array_remove(array[p.reading_id, p.tare_id], null) into v_mine from public.paddy_purchases p where p.id = (j ->> 'replaces')::uuid;
  end if;
  select count(*), sum(case when r.id = new.reading_id then r.kg else -r.kg end) into n, v_sum
    from public.readings r join public.devices d on d.id = r.device_id and d.kind = 'scale'
    where r.id in (new.reading_id, new.tare_id) and r.mill_id = new.mill_id and r.stable and (not r.used or r.id = any (v_mine))
      and r.at between new.created_at - interval '12 hours' and new.created_at + interval '10 minutes';
  if new.reading_id is not null and n = num_nonnulls(new.reading_id, new.tare_id) and abs(v_sum - v_kg) < 0.1 then
    update public.readings set used = true where id in (new.reading_id, new.tare_id);
    new.weighed := 'scale';
  else
    new.weighed := 'typed'; new.reading_id := null; new.tare_id := null;
  end if;
  return new;
end $$;
create trigger weight before insert on public.paddy_purchases for each row execute function public.check_weight();
create trigger weight before insert on public.toll_lots for each row execute function public.check_weight();

-- ---------------------------------------------------------------- the dryer

create table public.drying_loads (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  lot_id uuid references public.toll_lots,     -- somebody else's paddy; empty: the mill's own
  how text not null default 'machine' check (how in ('machine', 'sun')),
  device_id uuid references public.devices,    -- the sensor in this dryer
  wet_kg numeric(10,1) not null check (wet_kg > 0 and wet_kg <= 200000),
  wet_pct numeric(4,1) not null check (wet_pct between 8 and 45),
  dry_kg numeric(10,1) check (dry_kg > 0),     -- these five when it is done
  dry_pct numeric(4,1) check (dry_pct between 5 and 40),
  fuel text check (fuel in ('husk', 'diesel', 'gas', 'wood', 'electric')),
  fuel_amount numeric(8,1) check (fuel_amount >= 0), -- kg of husk or wood, litres of diesel, kg of gas, kWh
  done_at timestamptz,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(), -- when it went in
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  check (dry_kg <= wet_kg and dry_pct <= wet_pct),
  constraint dried check (num_nulls(dry_kg, dry_pct, done_at) in (0, 3)),
  check (done_at >= created_at)
);
create index on public.drying_loads (lot_id) where lot_id is not null;
call public.protect('drying_loads', '{owner,manager,operator,accountant,viewer}', '{owner,manager,operator}', '{owner,manager,operator}', 500, false);

-- A load is finished once. After that it is only hidden, by the owner or a manager.
create function public.guard_drying() returns trigger
language plpgsql set search_path = '' as $$
declare may text[] := array['deleted_at', 'updated_at'];
begin
  if new.done_at > now() + interval '10 minutes' then raise exception 'Tanggal tidak boleh di masa depan.' using errcode = 'P0001'; end if;
  if tg_op = 'INSERT' then return new; end if;
  if old.done_at is null then may := may || array['dry_kg', 'dry_pct', 'fuel', 'fuel_amount', 'done_at', 'device_id']; end if;
  if to_jsonb(old) - may is distinct from to_jsonb(new) - may or old.deleted_at is not null then
    raise exception 'Catatan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if public.from_app() and new.deleted_at is not null and not public.has_mill_role(old.mill_id, '{owner,manager}') then
    raise exception 'Hanya pemilik atau manajer yang bisa menghapus catatan ini.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger drying before insert or update on public.drying_loads for each row execute function public.guard_drying();
create trigger lot before insert or update on public.drying_loads for each row execute function public.lock_lot();
create trigger settle after insert or update on public.drying_loads for each row when (new.lot_id is not null) execute function public.settle_lot();

-- The same as in file 20: water that was dried out of somebody's paddy is not there any more either.
create or replace function public.toll_left(p_lot uuid) returns table (paddy numeric, rice numeric, broken numeric, bran numeric, husk numeric, fee bigint, milled boolean, agreed boolean)
language sql stable security definer set search_path = '' as $$
  with made as (
    select coalesce(sum(paddy_kg), 0) as paddy, coalesce(sum(due_kg), 0) as rice, coalesce(sum(broken_kg) filter (where extras = 'owner'), 0) as broken,
      coalesce(sum(bran_kg) filter (where extras = 'owner'), 0) as bran, coalesce(sum(husk_kg) filter (where extras = 'owner'), 0) as husk, coalesce(sum(fee_rp), 0) as fee, count(*) > 0 as milled
    from public.toll_sums where lot_id = p_lot
  ), gone as (
    select coalesce(sum(kg) filter (where item = 'paddy'), 0) as paddy, coalesce(sum(kg) filter (where item = 'rice'), 0) as rice, coalesce(sum(kg) filter (where item = 'broken'), 0) as broken,
      coalesce(sum(kg) filter (where item = 'bran'), 0) as bran, coalesce(sum(kg) filter (where item = 'husk'), 0) as husk
    from public.toll_outs where lot_id = p_lot and deleted_at is null
  )
  select l.paddy_kg - made.paddy - gone.paddy - coalesce((select sum(d.wet_kg - d.dry_kg) from public.drying_loads d where d.lot_id = p_lot and d.deleted_at is null), 0),
    made.rice - gone.rice, made.broken - gone.broken, made.bran - gone.bran, made.husk - gone.husk,
    (made.fee - coalesce((select sum(f.amount_rp) from public.toll_fees f where f.lot_id = p_lot and f.deleted_at is null), 0))::bigint, made.milled, l.terms_id is not null
  from public.toll_lots l, made, gone where l.id = p_lot
$$;
