-- Giling: expenses, farmer advances (kasbon) and buyer orders. Run after the first four files.
--
--  expenses        money spent at a mill: diesel, electricity, wages, repairs, transport, other.
--                  The app uses them as the real milling cost per kg when there are any.
--  advances        cash lent to a farmer (give) or paid back in cash (repay). What a farmer still
--                  owes = given - repaid in cash - taken off their paddy purchases.
--  paddy_purchases.advance_rp   how much of a purchase was kept back to pay off the farmer's advance.
--                  Never more than the purchase, never more than the farmer still owes.
--  orders          rice (or broken rice, bran, husk) a buyer ordered. Sales can point at an order;
--                  what is left to deliver = ordered - sold against it.
--
-- Same rules as everything else: records are never edited, only hidden; who wrote them and when
-- never changes; each role only does its job.

-- ---------------------------------------------------------------- tables

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  kind text not null check (kind in ('diesel', 'electricity', 'wages', 'repair', 'transport', 'other')),
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 100000000000),
  spent_on date not null default current_date,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index on public.expenses (mill_id, spent_on);

create table public.advances (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  farmer_id uuid not null references public.farmers,
  mill_id uuid references public.mills on delete set null, -- where the cash changed hands
  kind text not null default 'give' check (kind in ('give', 'repay')),
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 10000000000),
  given_on date not null default current_date,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index on public.advances (org_id, farmer_id);

alter table public.paddy_purchases add column advance_rp bigint not null default 0 check (advance_rp >= 0);
alter table public.paddy_purchases add constraint buy_advance_max
  check (advance_rp <= round((gross_kg - deduction_kg) * price_per_kg)) not valid;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  buyer_id uuid not null references public.buyers,
  item text not null default 'rice' check (item in ('rice', 'broken', 'bran', 'husk')),
  kg numeric(10,1) not null check (kg > 0 and kg <= 2000000),
  price_per_kg integer check (price_per_kg is null or price_per_kg between 1 and 100000),
  due_on date,
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index on public.orders (mill_id);

alter table public.sales add column order_id uuid references public.orders;
create index on public.sales (order_id) where order_id is not null;

-- ---------------------------------------------------------------- who may use them

revoke all on public.expenses, public.advances, public.orders from anon;
revoke truncate, references, trigger, delete on public.expenses, public.advances, public.orders from authenticated;

alter table public.expenses enable row level security;
alter table public.advances enable row level security;
alter table public.orders enable row level security;

-- Expenses: money people read; owner, manager and accountant write; only owner and manager hide.
create policy exp_read on public.expenses for select to authenticated
  using (mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')));
create policy exp_add on public.expenses for insert to authenticated
  with check (mill_id in (select public.my_mill_ids('{owner,manager,accountant}')));
create policy exp_edit on public.expenses for update to authenticated
  using (mill_id in (select public.my_mill_ids('{owner,manager}'))) with check (mill_id in (select public.my_mill_ids('{owner,manager}')));

-- Advances: the gate clerk reads them (to take an advance off a purchase), owner and manager lend.
create policy adv_read on public.advances for select to authenticated
  using (org_id in (select public.my_org_ids('{owner,manager,clerk,accountant,viewer}')));
create policy adv_add on public.advances for insert to authenticated
  with check (org_id in (select public.my_org_ids('{owner,manager}'))
    and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager}'))));
create policy adv_edit on public.advances for update to authenticated
  using (org_id in (select public.my_org_ids('{owner,manager}'))) with check (org_id in (select public.my_org_ids('{owner,manager}')));

-- Orders: money people and the operator (who plans the milling) read; owner and manager write.
create policy ord_read on public.orders for select to authenticated
  using (mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}')));
create policy ord_add on public.orders for insert to authenticated
  with check (mill_id in (select public.my_mill_ids('{owner,manager}')));
create policy ord_edit on public.orders for update to authenticated
  using (mill_id in (select public.my_mill_ids('{owner,manager}'))) with check (mill_id in (select public.my_mill_ids('{owner,manager}')));

-- ---------------------------------------------------------------- rules

-- Same as before, with the new tables: what may change after a record is saved.
create or replace function public.guard_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  foreach k in array array['id', 'org_id', 'mill_id', 'created_by', 'created_at'] loop
    if o ? k and (o -> k) is distinct from (n -> k) then
      -- a mill that is removed for good clears advances.mill_id by itself; that is allowed
      continue when tg_table_name = 'advances' and k = 'mill_id' and (n ->> 'mill_id') is null and not public.from_app();
      raise exception 'Bagian ini tidak bisa diubah (%).', k using errcode = 'P0001';
    end if;
  end loop;
  if not public.from_app() then return new; end if;

  if tg_table_name = 'gate_visits' then
    if (o - 'done_at' - 'deleted_at' - 'updated_at') is distinct from (n - 'done_at' - 'deleted_at' - 'updated_at') then
      raise exception 'Data truk tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'machines' then
    if not public.has_mill_role(old.mill_id, '{owner,manager}')
       and (o - 'last_service_on') is distinct from (n - 'last_service_on') then
      raise exception 'Hanya pemilik atau manajer yang bisa mengubah mesin.' using errcode = '42501';
    end if;
  elsif tg_table_name in ('paddy_purchases', 'milling_runs', 'sales', 'stock_adjustments', 'expenses') then
    if new.deleted_at is distinct from old.deleted_at
       and not public.has_mill_role(old.mill_id, '{owner,manager}') then
      raise exception 'Hanya pemilik atau manajer yang bisa menghapus catatan ini.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'orders' then
    -- An order is only closed or removed; the amounts are never rewritten.
    if (o - 'closed_at' - 'deleted_at') is distinct from (n - 'closed_at' - 'deleted_at') then
      raise exception 'Pesanan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- Same as before, plus the dates of expenses and advances.
create or replace function public.guard_insert() returns trigger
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

  -- Day of an expense or advance: not in the future (+1 day for Jakarta), at most about a year back;
  -- the accountant may enter the last 45 days (for example last month's electricity bill).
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

-- Links: farmers, buyers, trucks and orders must belong to the same company, mill and buyer.
create or replace function public.check_links() returns trigger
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

-- What a farmer still owes on advances, from every record the database has.
create or replace function public.advance_left(p_farmer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end)
                   from public.advances a where a.farmer_id = p_farmer and a.deleted_at is null), 0)
       - coalesce((select sum(p.advance_rp) from public.paddy_purchases p
                   where p.farmer_id = p_farmer and p.deleted_at is null), 0)
$$;

-- A purchase never takes more off than the farmer still owes. If two phones with no signal both
-- took the advance off, the second is reduced instead of refused, so no purchase is ever lost.
create or replace function public.cap_advance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_left bigint;
begin
  if coalesce(new.advance_rp, 0) > 0 then
    perform pg_advisory_xact_lock(hashtext('advance:' || new.farmer_id));
    v_left := greatest(0, public.advance_left(new.farmer_id));
    new.advance_rp := least(new.advance_rp, v_left, round((new.gross_kg - new.deduction_kg) * new.price_per_kg)::bigint);
  end if;
  return new;
end $$;

-- A cash repayment can be no more than what is owed.
create or replace function public.check_repay() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'repay' then
    perform pg_advisory_xact_lock(hashtext('advance:' || new.farmer_id));
    if new.amount_rp > public.advance_left(new.farmer_id) then
      raise exception 'Bayaran lebih besar dari sisa kasbon.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- Hiding an advance that was already (partly) paid back would leave a negative balance.
create or replace function public.check_unadvance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and old.kind = 'give'
     and public.advance_left(old.farmer_id) - old.amount_rp < 0 then
    raise exception 'Kasbon ini sudah dibayar sebagian. Catat pengembaliannya saja.' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['expenses', 'advances', 'orders'] loop
    execute format('create trigger stamp before insert on public.%I for each row execute function public.stamp_created_by()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
    execute format('create trigger guard before update on public.%I for each row execute function public.guard_update()', t);
    execute format('create trigger guard_new before insert on public.%I for each row execute function public.guard_insert()', t);
  end loop;
  -- expenses and advances: only hidden, never rewritten (orders have their own rule in guard_update)
  foreach t in array array['expenses', 'advances'] loop
    execute format('create trigger locked before update on public.%I for each row execute function public.only_hide_or_pay()', t);
  end loop;
  execute 'create trigger links before insert or update on public.advances for each row execute function public.check_links()';
  execute 'create trigger links before insert or update on public.orders for each row execute function public.check_links()';
end $$;
create trigger cap_advance before insert on public.paddy_purchases for each row execute function public.cap_advance();
create trigger repay before insert on public.advances for each row execute function public.check_repay();
create trigger unadvance before update on public.advances for each row execute function public.check_unadvance();

-- Internal only: the app adds up advances itself from what each person may read.
revoke execute on function public.advance_left(uuid) from public, anon, authenticated;
revoke execute on function public.cap_advance() from public, anon, authenticated;
revoke execute on function public.check_repay() from public, anon, authenticated;
revoke execute on function public.check_unadvance() from public, anon, authenticated;
revoke execute on function public.guard_update() from public, anon, authenticated;
revoke execute on function public.guard_insert() from public, anon, authenticated;
revoke execute on function public.check_links() from public, anon, authenticated;

-- Stop one account from filling the database with orders.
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
  elsif tg_table_name = 'orders' then
    perform pg_advisory_xact_lock(hashtext('orders:' || new.mill_id));
    select count(*) into n from public.orders where mill_id = new.mill_id and closed_at is null and deleted_at is null;
    if n >= 500 then raise exception 'Batas 500 pesanan terbuka per pabrik.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger limits before insert on public.orders for each row execute function public.limit_rows();
revoke execute on function public.limit_rows() from public, anon, authenticated;

-- ---------------------------------------------------------------- totals the app reads

-- What each farmer still owes, counting purchases at every mill (also ones a gate clerk of one
-- mill cannot read). Runs as the database owner, so it filters to the reader's own companies itself.
create view public.advance_balance with (security_barrier) as
select a.farmer_id, a.org_id,
  (sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end)
    - coalesce((select sum(p.advance_rp) from public.paddy_purchases p
                where p.farmer_id = a.farmer_id and p.deleted_at is null), 0))::bigint as left_rp,
  max(a.given_on) filter (where a.kind = 'give') as last_given_on
from public.advances a
where a.deleted_at is null
  and a.org_id in (select public.my_org_ids('{owner,manager,clerk,accountant,viewer}'))
group by a.farmer_id, a.org_id;

-- How much of each order has been delivered (sales against it), for everyone who may see orders,
-- including the operator, who may not read the sales themselves.
create view public.order_status with (security_barrier) as
select o.id as order_id, o.mill_id,
  coalesce(sum(s.kg) filter (where s.deleted_at is null), 0)::numeric(12,1) as delivered_kg
from public.orders o
left join public.sales s on s.order_id = o.id
where o.deleted_at is null
  and o.mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'))
group by o.id, o.mill_id;

create index on public.paddy_purchases (farmer_id) where advance_rp > 0;
revoke all on public.advance_balance, public.order_status from anon, public;
revoke all on public.advance_balance, public.order_status from authenticated;
grant select on public.advance_balance, public.order_status to authenticated;
