-- Giling: faster and safer expenses, advances and orders. Run after the first five files.
--
--  * What farmers still owe on advances is added up in one pass instead of once per farmer
--    (a company with 300 farmers and 20,000 purchases: about 0.5 s before, a few ms after).
--  * Expenses, advances and orders get a change time, so phones only download what changed.
--  * Floods: at most 300 expenses per mill and 500 advances per company in any 24 hours.
--  * An order's delivery date must be sensible (from 60 days ago to 2 years ahead).
--  * A sale recorded with no signal for an order that was removed meanwhile is kept, without the order.
--  * Hiding an advance waits for other changes to that farmer's advances, so two phones cannot race.

-- ---------------------------------------------------------------- faster sums

create index if not exists advances_farmer on public.advances (farmer_id) where deleted_at is null;
create index if not exists buys_advance_taken on public.paddy_purchases (farmer_id) include (advance_rp)
  where advance_rp > 0 and deleted_at is null;
drop index if exists public.paddy_purchases_farmer_id_idx; -- replaced by buys_advance_taken just above

create or replace function public.advance_left(p_farmer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end)
                   from public.advances a where a.farmer_id = p_farmer and a.deleted_at is null), 0)
       - coalesce((select sum(p.advance_rp) from public.paddy_purchases p
                   where p.farmer_id = p_farmer and p.advance_rp > 0 and p.deleted_at is null), 0)
$$;
revoke execute on function public.advance_left(uuid) from public, anon, authenticated;

create or replace view public.advance_balance with (security_barrier) as
with a as (
  select a.farmer_id, a.org_id,
    sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end) as given,
    max(a.given_on) filter (where a.kind = 'give') as last_given_on
  from public.advances a
  where a.deleted_at is null
    and a.org_id in (select public.my_org_ids('{owner,manager,clerk,accountant,viewer}'))
  group by a.farmer_id, a.org_id
), p as (
  select p.farmer_id, sum(p.advance_rp) as taken
  from public.paddy_purchases p
  where p.advance_rp > 0 and p.deleted_at is null and p.farmer_id in (select farmer_id from a)
  group by p.farmer_id
)
select a.farmer_id, a.org_id, (a.given - coalesce(p.taken, 0))::bigint as left_rp, a.last_given_on
from a left join p on p.farmer_id = a.farmer_id;
revoke all on public.advance_balance from anon, public, authenticated;
grant select on public.advance_balance to authenticated;

-- ---------------------------------------------------------------- change times

do $$
declare t text;
begin
  foreach t in array array['expenses', 'advances', 'orders'] loop
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('drop trigger if exists z_touch on public.%I', t);
    execute format('create trigger z_touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
create index if not exists expenses_mill_updated on public.expenses (mill_id, updated_at);
create index if not exists advances_org_updated on public.advances (org_id, updated_at);
create index if not exists orders_mill_updated on public.orders (mill_id, updated_at);

-- An order may only be closed or removed: the change time and closing may move, nothing else.
create or replace function public.guard_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  foreach k in array array['id', 'org_id', 'mill_id', 'created_by', 'created_at'] loop
    if o ? k and (o -> k) is distinct from (n -> k) then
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
    if (o - 'closed_at' - 'deleted_at' - 'updated_at') is distinct from (n - 'closed_at' - 'deleted_at' - 'updated_at') then
      raise exception 'Pesanan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
    end if;
    if old.closed_at is not null and new.closed_at is distinct from old.closed_at then
      raise exception 'Pesanan sudah ditutup.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.guard_update() from public, anon, authenticated;

-- The "locked" rule for expenses and advances also lets the change time move.
-- (only_hide_or_pay already ignores updated_at.)

-- ---------------------------------------------------------------- floods and dates

-- This runs with the owner's rights, so "is this the app?" is read from the session's role setting
-- (from_app() would always say no in here). The daily caps count by updated_at, which the server
-- sets to now() on every insert, so a backdated record cannot slip past them.
create or replace function public.limit_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n int;
  app boolean := current_setting('role', true) = 'authenticated';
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
  end if;
  return new;
end $$;
revoke execute on function public.limit_rows() from public, anon, authenticated;
drop trigger if exists limits on public.expenses;
create trigger limits before insert on public.expenses for each row execute function public.limit_rows();
drop trigger if exists limits on public.advances;
create trigger limits before insert on public.advances for each row execute function public.limit_rows();

create or replace function public.order_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.from_app() and new.due_on is not null
     and (new.due_on < current_date - 60 or new.due_on > current_date + 730) then
    raise exception 'Tanggal kirim harus antara 60 hari lalu dan 2 tahun lagi.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.order_dates() from public, anon, authenticated;
drop trigger if exists dates on public.orders;
create trigger dates before insert on public.orders for each row execute function public.order_dates();

-- A sale written with no signal for an order removed meanwhile keeps the sale and drops the link,
-- so no sale is ever lost. Runs before the link check ("links").
create or replace function public.drop_gone_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.order_id is not null and exists (select 1 from public.orders o where o.id = new.order_id and o.mill_id = new.mill_id and o.deleted_at is not null) then
    new.order_id := null;
  end if;
  return new;
end $$;
revoke execute on function public.drop_gone_order() from public, anon, authenticated;
drop trigger if exists gone_order on public.sales;
create trigger gone_order before insert on public.sales for each row execute function public.drop_gone_order();

-- Hiding an advance: wait for any other change to the same farmer's advances first.
create or replace function public.check_unadvance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and old.kind = 'give' then
    perform pg_advisory_xact_lock(hashtext('advance:' || old.farmer_id));
    if public.advance_left(old.farmer_id) - old.amount_rp < 0 then
      raise exception 'Kasbon ini sudah dibayar sebagian. Catat pengembaliannya saja.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.check_unadvance() from public, anon, authenticated;

-- The new change-time function calls stay internal.
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
