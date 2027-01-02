-- File 20: jasa giling (toll milling): paddy that belongs to somebody else. It never mixes with the mill's own stock and profit.
--   toll_owners  whose paddy it is: a farmer, a trader, Bulog
--   toll_terms   what was agreed with them: the fee, the rice to give back, who keeps the bran. Money, so the gate and the operator never see it
--   toll_lots    one delivery of their paddy
--   toll_runs    what came out when (a part of) it was milled
--   toll_outs    what was handed back
--   toll_fees    the fee that was paid

create table public.toll_owners (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80 and name !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]'),
  kind text not null default 'farmer' check (kind in ('farmer', 'trader', 'bulog', 'other')),
  phone text check (phone is null or length(phone) <= 30),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);

-- Never changed: new terms are a new row, and hold for the lots that come after it.
create table public.toll_terms (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  owner_id uuid not null references public.toll_owners on delete cascade,
  fee_how text not null check (fee_how in ('paddy', 'rice', 'share')), -- rupiah per kg of paddy, rupiah per kg of rice, or a part of the rice
  fee_rp integer check (fee_rp between 0 and 100000),
  fee_pct numeric(4,1) check (fee_pct between 0.1 and 50),
  rice_pct numeric(4,1) check (rice_pct between 30 and 80), -- the rice to give back from 100 kg of paddy, when that was agreed; empty: what really came out
  extras text not null default 'mill' check (extras in ('mill', 'owner')), -- who keeps the broken rice, bran and husk
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint toll_fee check (case fee_how when 'share' then fee_pct is not null and fee_rp is null else fee_rp is not null and fee_pct is null end)
);

create table public.toll_lots (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  owner_id uuid not null references public.toll_owners,
  terms_id uuid references public.toll_terms, -- filled in by the database: the newest terms of this owner. Empty: nothing was agreed yet
  code text, -- the number of the lot, filled in by the database: T260102-1
  paddy_kg numeric(10,1) not null check (paddy_kg > 0 and paddy_kg <= 200000),
  moisture_pct numeric(4,1) check (moisture_pct between 0 and 40),
  sacks integer check (sacks between 1 and 10000),
  doc_no text check (doc_no is null or (length(doc_no) <= 60 and doc_no !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')), -- the order or delivery note, for Bulog
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  settled_at timestamptz, -- by the database: everything is milled, handed back and paid
  closed_at timestamptz,  -- by a person: finished, although something was left
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.toll_runs (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  lot_id uuid not null references public.toll_lots on delete cascade,
  paddy_kg numeric(10,1) not null check (paddy_kg > 0 and paddy_kg <= 200000),
  rice_kg numeric(10,1) not null check (rice_kg > 0),
  broken_kg numeric(10,1) not null default 0 check (broken_kg >= 0),
  bran_kg numeric(10,1) not null default 0 check (bran_kg >= 0),
  husk_kg numeric(10,1) not null default 0 check (husk_kg >= 0),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  check (rice_kg + broken_kg + bran_kg + husk_kg <= paddy_kg)
);

create table public.toll_outs (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  lot_id uuid not null references public.toll_lots on delete cascade,
  item text not null default 'rice' check (item in ('paddy', 'rice', 'broken', 'bran', 'husk')),
  kg numeric(10,1) not null check (kg > 0 and kg <= 200000),
  taken_by text not null check (length(trim(taken_by)) between 1 and 80 and taken_by !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]'),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.toll_fees (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  lot_id uuid not null references public.toll_lots on delete cascade,
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 100000000000),
  how text not null default 'cash' check (how in ('cash', 'transfer')),
  paid_at timestamptz not null default now(), -- the server's time, for the cash box
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);

create index on public.toll_terms (owner_id, created_at desc);
create index on public.toll_runs (lot_id);
create index on public.toll_outs (lot_id);
create index on public.toll_fees (lot_id);

-- ---------------------------------------------------------------- who may what

--                      table          read                                                add                           change              a day
call public.protect('toll_owners', '{owner,manager,clerk,accountant,viewer}',          '{owner,manager,clerk}',      '{owner,manager}', 1000, false);
call public.protect('toll_terms',  '{owner,manager,accountant,viewer}',                '{owner,manager}',            null,              1000);
call public.protect('toll_lots',   '{owner,manager,clerk,operator,accountant,viewer}', '{owner,manager,clerk}',      '{owner,manager}', 1000, false);
call public.protect('toll_runs',   '{owner,manager,operator,accountant,viewer}',       '{owner,manager,operator}',   '{owner,manager}', 1000);
call public.protect('toll_outs',   '{owner,manager,accountant,viewer}',                '{owner,manager}',            '{owner,manager}', 1000);
call public.protect('toll_fees',   '{owner,manager,accountant,viewer}',                '{owner,manager,accountant}', '{owner,manager}', 1000);

-- For the list on screen: the operator gets the names, never a phone number.
create view public.my_toll_owners with (security_barrier) as
select id, mill_id, name, kind, case when mill_id in (select public.my_mill_ids('{owner,manager,clerk,accountant,viewer}')) then phone end as phone, created_at, created_by, deleted_at
from public.toll_owners where mill_id in (select public.my_mill_ids(enum_range(null::public.role_t)));

-- ---------------------------------------------------------------- the sums of a milling result

-- What each result means for the two sides: the rice to give back, the rice the mill keeps, and the fee in rupiah.
--   agreed beforehand (rice_pct): that much rice goes back, whatever came out. More is for the mill, less is made up by the mill
--   a part of the rice (share):   taken off what goes back
-- This one is for the other sums in these files. The app reads toll_results below.
create view public.toll_sums with (security_barrier) as
select r.id, r.mill_id, r.lot_id, r.created_at, r.deleted_at, r.paddy_kg, r.rice_kg, r.broken_kg, r.bran_kg, r.husk_kg, t.extras,
  s.due_kg, r.rice_kg - s.due_kg as kept_kg,
  case t.fee_how when 'paddy' then round(r.paddy_kg * t.fee_rp) when 'rice' then round(s.base_kg * t.fee_rp) when 'share' then 0 end::bigint as fee_rp
from public.toll_runs r
join public.toll_lots l on l.id = r.lot_id and l.deleted_at is null
left join public.toll_terms t on t.id = l.terms_id
left join lateral (
  select b.base_kg, round(b.base_kg * (1 - coalesce(t.fee_pct, 0) / 100), 1) as due_kg
  from (select case when t.id is not null then round(coalesce(r.paddy_kg * t.rice_pct / 100, r.rice_kg), 1) end as base_kg) b
) s on true
where r.deleted_at is null;

-- The operator gets the kilos that were milled, and not what was agreed or earned.
create view public.toll_results with (security_barrier) as
select id, mill_id, lot_id, created_at, deleted_at, paddy_kg, rice_kg, broken_kg, bran_kg, husk_kg,
  case when money then extras end as extras, case when money then due_kg end as due_kg, case when money then kept_kg end as kept_kg, case when money then fee_rp end as fee_rp
from (select t.*, t.mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')) as money from public.toll_sums t
      where t.mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'))) seen;
grant select on public.my_toll_owners, public.toll_results to app_user;

-- What is left of a lot: paddy to mill, goods to hand back, and the fee still to be paid. Below zero is never right.
create function public.toll_left(p_lot uuid) returns table (paddy numeric, rice numeric, broken numeric, bran numeric, husk numeric, fee bigint, milled boolean, agreed boolean)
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
  select l.paddy_kg - made.paddy - gone.paddy, made.rice - gone.rice, made.broken - gone.broken, made.bran - gone.bran, made.husk - gone.husk,
    (made.fee - coalesce((select sum(f.amount_rp) from public.toll_fees f where f.lot_id = p_lot and f.deleted_at is null), 0))::bigint, made.milled, l.terms_id is not null
  from public.toll_lots l, made, gone where l.id = p_lot
$$;

-- ---------------------------------------------------------------- the checks

-- A number of its own for every lot and sheet: a letter, the day in Jakarta, and how many there were that day.
create function public.next_code() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_start text := tg_argv[0] || to_char(new.created_at at time zone 'Asia/Jakarta', 'YYMMDD') || '-';
  n int;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name || ':code:' || new.mill_id));
  execute format('select coalesce(max(substr(code, %s)::int), 0) + 1 from public.%I where mill_id = $1 and starts_with(code, $2)', length(v_start) + 1, tg_table_name) into n using new.mill_id, v_start;
  new.code := v_start || n;
  return new;
end $$;

-- A new lot takes the newest terms of its owner. Times that the database keeps cannot be sent.
create function public.start_lot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.settled_at := null; new.closed_at := null;
  new.terms_id := (select t.id from public.toll_terms t where t.owner_id = new.owner_id and t.mill_id = new.mill_id order by t.created_at desc, t.id limit 1);
  return new;
end $$;

-- The same as in file 13, for the new tables too: what a record points at is of the same mill.
create or replace function public.check_links() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  r record;
  v_there boolean;
begin
  for r in select * from (values
    ('farmer_id', 'farmers', 'Petani'), ('buyer_id', 'buyers', 'Pembeli'), ('gate_visit_id', 'gate_visits', 'Truk'), ('owner_id', 'toll_owners', 'Pemilik gabah'),
    ('lot_id', 'toll_lots', 'Titipan'), ('run_id', 'milling_runs', 'Hasil giling'), ('toll_run_id', 'toll_runs', 'Hasil giling'), ('sheet_id', 'quality_sheets', 'Lembar mutu'), ('device_id', 'devices', 'Alat')
  ) as v(col, tbl, what) where j ->> col is not null loop
    execute format('select exists (select 1 from public.%I where id = $1 and mill_id = $2)', r.tbl) into v_there using (j ->> r.col)::uuid, new.mill_id;
    if not v_there then raise exception '% tidak ditemukan di pabrik ini.', r.what using errcode = 'P0001'; end if;
  end loop;
  if j ->> 'order_id' is not null
     and not exists (select 1 from public.orders o where o.id = (j ->> 'order_id')::uuid
       and o.mill_id = new.mill_id and o.buyer_id = (j ->> 'buyer_id')::uuid and o.item = (j ->> 'item')) then
    raise exception 'Pesanan tidak cocok dengan pembeli, barang atau pabrik ini.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Everything done with a lot waits for its turn, and nothing is added to a lot that is closed or removed.
create function public.lock_lot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.lot_id is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('lot:' || new.lot_id));
  if tg_op = 'INSERT' and not exists (select 1 from public.toll_lots where id = new.lot_id and deleted_at is null and closed_at is null) then
    raise exception 'Titipan ini sudah ditutup atau dihapus.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- A lot is closed or removed, and gets other terms. Its weight never changes. Other terms after milling change what is owed, so then only the owner may.
create function public.guard_lot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  may text[] := array['terms_id', 'settled_at', 'closed_at', 'deleted_at', 'updated_at'];
  app boolean := current_setting('role', true) = 'app_user';
begin
  perform pg_advisory_xact_lock(hashtext('lot:' || old.id));
  if app and pg_trigger_depth() = 1 then new.settled_at := old.settled_at; end if; -- only settle_lot below sets it
  if new.closed_at is not null then new.closed_at := coalesce(old.closed_at, now()); end if;
  if to_jsonb(old) - may is distinct from to_jsonb(new) - may or old.deleted_at is not null then
    raise exception 'Titipan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if old.closed_at is not null and new.closed_at is distinct from old.closed_at then
    raise exception 'Titipan sudah ditutup.' using errcode = 'P0001';
  end if;
  if new.terms_id is distinct from old.terms_id then
    if old.closed_at is not null or not exists (select 1 from public.toll_terms t where t.id = new.terms_id and t.owner_id = old.owner_id) then
      raise exception 'Kesepakatan ini bukan untuk pemilik gabah ini.' using errcode = 'P0001';
    end if;
    if app and old.terms_id is not null and not public.has_mill_role(old.mill_id, '{owner}') and exists (select 1 from public.toll_runs r where r.lot_id = old.id and r.deleted_at is null) then
      raise exception 'Sudah digiling. Hanya pemilik yang bisa mengubah kesepakatannya.' using errcode = '42501';
    end if;
  end if;
  if new.deleted_at is not null and exists (select 1 from public.toll_runs where lot_id = old.id and deleted_at is null
      union all select 1 from public.toll_outs where lot_id = old.id and deleted_at is null union all select 1 from public.toll_fees where lot_id = old.id and deleted_at is null) then
    raise exception 'Hapus dulu hasil giling, penyerahan dan pembayaran titipan ini.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- After every change: nothing may be below zero, and a lot with nothing left is settled. Runs after the change, under the lock of lock_lot and guard_lot.
create function public.settle_lot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lot uuid := case when tg_table_name = 'toll_lots' then new.id else (to_jsonb(new) ->> 'lot_id')::uuid end;
  x record;
  v_settled boolean;
begin
  select * into x from public.toll_left(v_lot);
  if x.paddy < -0.05 then raise exception 'Gabah titipan ini tidak cukup.' using errcode = 'P0001', hint = 'lot_empty'; end if;
  if x.rice < -0.05 and not x.agreed then raise exception 'Isi dulu kesepakatan ongkosnya, supaya beras yang harus dikembalikan bisa dihitung.' using errcode = 'P0001', hint = 'no_terms'; end if;
  if least(x.rice, x.broken, x.bran, x.husk) < -0.05 then raise exception 'Lebih banyak dari yang harus diserahkan.' using errcode = 'P0001', hint = 'too_much_out'; end if;
  if x.fee < 0 then raise exception 'Pembayaran lebih besar dari ongkos gilingnya.' using errcode = 'P0001', hint = 'too_much_paid'; end if;
  v_settled := x.agreed and x.milled and greatest(x.paddy, x.rice, x.broken, x.bran, x.husk) < 0.05 and x.fee = 0;
  update public.toll_lots set settled_at = case when v_settled then now() end where id = v_lot and (settled_at is not null) <> v_settled;
  return null;
end $$;

create function public.stamp_fee() returns trigger
language plpgsql set search_path = '' as $$ begin new.paid_at := now(); return new; end $$;
create trigger paid before insert on public.toll_fees for each row execute function public.stamp_fee();

-- That a lot is settled by itself is not history: only what a person did with it is.
drop trigger audit on public.toll_lots;
create trigger audit after insert or update of terms_id, closed_at, deleted_at or delete on public.toll_lots for each row execute function public.write_audit();
create trigger code before insert on public.toll_lots for each row execute function public.next_code('T');
create trigger start before insert on public.toll_lots for each row execute function public.start_lot();
create trigger lot before update on public.toll_lots for each row execute function public.guard_lot();
create trigger settle after update of terms_id on public.toll_lots for each row execute function public.settle_lot();
do $$
declare t text;
begin
  foreach t in array array['toll_runs', 'toll_outs', 'toll_fees'] loop
    execute format('create trigger lot before insert or update on public.%I for each row execute function public.lock_lot()', t);
    execute format('create trigger settle after insert or update on public.%I for each row execute function public.settle_lot()', t);
  end loop;
end $$;
