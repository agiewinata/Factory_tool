-- File 23: when farmers harvest, how much a buyer may owe and until when, and old bills from before the app.

-- ---------------------------------------------------------------- the harvest calendar

-- Where the mill buys next is nobody's business but the owner's and the manager's.
create table public.plantings (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  farmer_id uuid not null references public.farmers,
  area_ha numeric(6,2) not null check (area_ha > 0 and area_ha <= 1000),
  variety text check (variety is null or (length(variety) <= 40 and variety !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  planted_on date not null check (planted_on between date '2020-01-01' and date '2100-01-01'),
  harvest_on date not null,
  expected_kg numeric(10,1) not null check (expected_kg > 0 and expected_kg <= 20000000),
  called_at timestamptz,
  closed_at timestamptz, -- the harvest is over
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  check (harvest_on between planted_on + 30 and planted_on + 365)
);
call public.protect('plantings', '{owner,manager}', '{owner,manager}', '{owner,manager}', 1000, false);

-- The day and the size of a harvest move; the farmer and the field do not.
create function public.guard_planting() returns trigger
language plpgsql set search_path = '' as $$
declare may text[] := array['harvest_on', 'expected_kg', 'called_at', 'closed_at', 'deleted_at', 'updated_at'];
begin
  if to_jsonb(old) - may is distinct from to_jsonb(new) - may or old.deleted_at is not null then
    raise exception 'Catatan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if new.called_at is distinct from old.called_at and new.called_at is not null then new.called_at := now(); end if;
  return new;
end $$;
create trigger planting before update on public.plantings for each row execute function public.guard_planting();

-- ---------------------------------------------------------------- old bills

-- What a buyer still owed the mill, or the mill a farmer, before they started with the app. Newer ones are sales and purchases.
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  buyer_id uuid references public.buyers,
  farmer_id uuid references public.farmers,
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 100000000000),
  since_on date not null default current_date check (since_on between date '2000-01-01' and date '2100-01-01'),
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  paid boolean not null default false,
  paid_how text check (paid_how in ('cash', 'transfer')),
  paid_at timestamptz, -- by the database
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint debt_of_one check (num_nonnulls(buyer_id, farmer_id) = 1)
);
create index on public.debts (buyer_id) where buyer_id is not null;
call public.protect('debts', '{owner,manager,accountant,viewer}', '{owner}', '{owner,manager,accountant}', 1000);

-- Paid once, by the same people as a sale (from a buyer) or a purchase (to a farmer), and above the limit of the mill only by the owner.
create function public.guard_debt() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  app boolean := current_setting('role', true) = 'app_user';
  before jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}' end;
  paying boolean := new.paid and not coalesce((before ->> 'paid')::boolean, false);
begin
  new.paid_at := case when paying then now() when new.paid then (before ->> 'paid_at')::timestamptz end;
  new.paid_how := case when paying then coalesce(new.paid_how, 'cash') when new.paid then before ->> 'paid_how' end;
  if tg_op = 'INSERT' and new.since_on > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal tagihan lama tidak boleh di depan hari ini.' using errcode = 'P0001';
  end if;
  if not app or public.has_mill_role(new.mill_id, '{owner}') then return new; end if;
  if new.deleted_at is not null or not new.paid and coalesce((before ->> 'paid')::boolean, false) then
    raise exception 'Hanya pemilik yang bisa menghapus tagihan lama atau membatalkan pembayarannya.' using errcode = '42501';
  end if;
  if paying and new.farmer_id is not null and (not public.has_mill_role(new.mill_id, '{manager}') or new.amount_rp > (select approve_over_rp from public.mills where id = new.mill_id)) then
    raise exception 'Pembayaran di atas batas perlu persetujuan pemilik.' using errcode = '42501', hint = 'needs_ok';
  end if;
  return new;
end $$;
create trigger debt before insert or update on public.debts for each row execute function public.guard_debt();

-- ---------------------------------------------------------------- limits for buyers

alter table public.buyers add column limit_rp bigint check (limit_rp between 0 and 100000000000), -- how much may be open at once; empty: no limit
  add column pay_days int check (pay_days between 0 and 365),                                     -- days to pay; empty: nothing agreed
  add column reminded_at timestamptz;
alter table public.sales add column due_on date, add column over_limit boolean not null default false; -- both by the database, when it is sold

-- How much a buyer may owe is up to the owner. Anyone who may write to a buyer may note that they did.
create function public.guard_buyer() returns trigger
language plpgsql set search_path = '' as $$
declare o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}' end;
begin
  if public.from_app() and not public.has_mill_role(new.mill_id, '{owner}')
     and (new.limit_rp is distinct from (o ->> 'limit_rp')::bigint or new.pay_days is distinct from (o ->> 'pay_days')::int) then
    raise exception 'Hanya pemilik yang bisa mengatur batas utang pembeli.' using errcode = '42501';
  end if;
  if new.reminded_at is distinct from (o ->> 'reminded_at')::timestamptz and new.reminded_at is not null then new.reminded_at := now(); end if;
  return new;
end $$;
create trigger terms before insert or update on public.buyers for each row execute function public.guard_buyer();

create function public.buyer_owes(p_buyer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(total_rp) from public.sales where buyer_id = p_buyer and not paid and deleted_at is null), 0)
        + coalesce((select sum(amount_rp) from public.debts where buyer_id = p_buyer and not paid and deleted_at is null), 0))::bigint
$$;
create index sales_open on public.sales (buyer_id) include (total_rp) where not paid and deleted_at is null;

-- A sale on credit gets its last day to pay. Above the buyer's limit only the owner can sell on. A sale that was written down with no signal
-- already left the mill, so that one is kept and marked; so is one that only puts a wrong record right.
create function public.check_credit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  new.over_limit := false; new.due_on := null;
  if new.paid then return new; end if;
  perform pg_advisory_xact_lock(hashtext('credit:' || new.buyer_id));
  select limit_rp, pay_days into b from public.buyers where id = new.buyer_id;
  new.due_on := (new.created_at at time zone 'Asia/Jakarta')::date + b.pay_days;
  new.over_limit := coalesce(public.buyer_owes(new.buyer_id) + round(new.kg * new.price_per_kg) > b.limit_rp, false);
  if new.over_limit and new.replaces is null and new.created_at > now() - interval '5 minutes'
     and current_setting('role', true) = 'app_user' and not public.has_mill_role(new.mill_id, '{owner}') then
    raise exception 'Utang pembeli ini akan melewati batasnya. Minta bayar dulu, atau minta pemilik yang mencatat.' using errcode = '42501', hint = 'over_limit';
  end if;
  return new;
end $$;
create trigger z_credit before insert on public.sales for each row execute function public.check_credit();
