-- Giling: keeping the business honest. Run after the first six files.
--
--  1. A photo of the scale for each purchase (Storage bucket "scale"), required per mill if the owner wants.
--  2. Daily cash counts: the server works out what should be in the cash box; a shortfall shows to the owner.
--  3. Owner approval above a limit for advances, expenses and paying for paddy.
--  4. and 5. Alerts are worked out in the app from what people may already read.
--  6. The owner's list of who added, hid or changed what (view "activity"), and names for staff (view "org_people").

-- ---------------------------------------------------------------- new columns

alter table public.organizations add column if not exists approve_over_rp bigint;
alter table public.organizations drop constraint if exists org_approve_over;
alter table public.organizations add constraint org_approve_over check (approve_over_rp is null or approve_over_rp between 1 and 100000000000) not valid;

alter table public.mills add column if not exists need_photo boolean not null default false;

alter table public.paddy_purchases add column if not exists photo text;
alter table public.paddy_purchases add column if not exists paid_at timestamptz;
alter table public.paddy_purchases add column if not exists pay_ok_at timestamptz;
alter table public.paddy_purchases add column if not exists pay_ok_by uuid;
alter table public.paddy_purchases drop constraint if exists buy_photo_path;
alter table public.paddy_purchases add constraint buy_photo_path check (photo is null or photo = mill_id::text || '/' || id::text || '.jpg') not valid;
alter table public.sales add column if not exists paid_at timestamptz;

alter table public.advances add column if not exists approved_at timestamptz;
alter table public.advances add column if not exists approved_by uuid;
alter table public.expenses add column if not exists approved_at timestamptz;
alter table public.expenses add column if not exists approved_by uuid;
-- Everything recorded before approvals existed counts as approved. (The locked and money rules are
-- paused for this one fill-in; the change time still moves, so phones pick it up.)
do $$
declare t text;
begin
  foreach t in array array['advances', 'expenses'] loop
    execute format('alter table public.%I disable trigger locked', t);
    if exists (select 1 from pg_trigger where tgname = 'money' and tgrelid = ('public.' || t)::regclass) then
      execute format('alter table public.%I disable trigger money', t);
    end if;
    execute format('update public.%I set approved_at = created_at where approved_at is null', t);
    execute format('alter table public.%I enable trigger locked', t);
    if exists (select 1 from pg_trigger where tgname = 'money' and tgrelid = ('public.' || t)::regclass) then
      execute format('alter table public.%I enable trigger money', t);
    end if;
  end loop;
end $$;

alter table public.audit_log add column if not exists org_id uuid;

-- ---------------------------------------------------------------- cash counts

-- for working out what should be in the cash box quickly
create index if not exists buys_paid_at on public.paddy_purchases (mill_id, paid_at) where paid_at is not null;
create index if not exists sales_paid_at on public.sales (mill_id, paid_at) where paid_at is not null;
create index if not exists expenses_approved_at on public.expenses (mill_id, approved_at);
create index if not exists advances_mill_approved_at on public.advances (mill_id, approved_at) where mill_id is not null;

create table if not exists public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  counted_rp bigint not null check (counted_rp between 0 and 1000000000000),
  expected_rp bigint,        -- filled in by the server
  since timestamptz,         -- the count before this one (server)
  parts jsonb,               -- what went in and out since then (server)
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists cash_counts_mill_created on public.cash_counts (mill_id, created_at);
create index if not exists cash_counts_mill_updated on public.cash_counts (mill_id, updated_at);
alter table public.cash_counts enable row level security;
revoke all on public.cash_counts from anon, public;
revoke truncate, references, trigger, delete on public.cash_counts from authenticated;
grant select, insert, update on public.cash_counts to authenticated;

drop policy if exists cash_read on public.cash_counts;
create policy cash_read on public.cash_counts for select to authenticated
  using (mill_id in (select public.my_mill_ids('{owner,manager,accountant}')));
drop policy if exists cash_add on public.cash_counts;
create policy cash_add on public.cash_counts for insert to authenticated
  with check (mill_id in (select public.my_mill_ids('{owner,manager,accountant}')));
drop policy if exists cash_edit on public.cash_counts;
create policy cash_edit on public.cash_counts for update to authenticated
  using (mill_id in (select public.my_mill_ids('{owner}'))) with check (mill_id in (select public.my_mill_ids('{owner}')));

-- What should be in the cash box: the last count, plus money in, minus money out since then.
-- Everything paid is taken as cash; the parts are kept so the owner can see each one.
create or replace function public.cash_expected() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last record;
  v_since timestamptz;
  s_in bigint; r_in bigint; b_out bigint; e_out bigint; a_out bigint;
begin
  perform pg_advisory_xact_lock(hashtext('cash:' || new.mill_id));
  new.created_at := now();
  select c.created_at, c.counted_rp into last from public.cash_counts c
    where c.mill_id = new.mill_id and c.deleted_at is null order by c.created_at desc limit 1;
  if last.created_at is null then
    -- The first count only sets what is in the box.
    new.since := null; new.expected_rp := null; new.parts := null;
    return new;
  end if;
  v_since := last.created_at;
  select coalesce(sum(total_rp), 0) into s_in from public.sales
    where mill_id = new.mill_id and paid and deleted_at is null and paid_at > v_since;
  select coalesce(sum(total_rp - advance_rp), 0) into b_out from public.paddy_purchases
    where mill_id = new.mill_id and paid and deleted_at is null and paid_at > v_since;
  select coalesce(sum(amount_rp), 0) into e_out from public.expenses
    where mill_id = new.mill_id and deleted_at is null and approved_at > v_since;
  select coalesce(sum(amount_rp) filter (where kind = 'give'), 0), coalesce(sum(amount_rp) filter (where kind = 'repay'), 0)
    into a_out, r_in from public.advances
    where mill_id = new.mill_id and deleted_at is null and approved_at > v_since;
  new.since := v_since;
  new.parts := jsonb_build_object('opening', last.counted_rp, 'sales', s_in, 'repaid', r_in,
                                  'paddy', b_out, 'expenses', e_out, 'advances', a_out);
  new.expected_rp := last.counted_rp + s_in + r_in - b_out - e_out - a_out;
  return new;
end $$;
revoke execute on function public.cash_expected() from public, anon, authenticated;
drop trigger if exists expected on public.cash_counts;
create trigger expected before insert on public.cash_counts for each row execute function public.cash_expected();

-- ---------------------------------------------------------------- money stamps and approvals

-- Who may skip approval: owners, and anything done outside the app (SQL editor, service key).
create or replace function public.money_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  app boolean := current_setting('role', true) = 'authenticated';
  v_org uuid;
  v_limit bigint;
  boss boolean;
  amt bigint;
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
begin
  if tg_table_name = 'advances' then v_org := new.org_id;
  else select m.org_id into v_org from public.mills m where m.id = (n ->> 'mill_id')::uuid; end if;
  select approve_over_rp into v_limit from public.organizations where id = v_org;
  boss := not app or public.is_org_owner(v_org);

  -- when it was paid, set by the server only
  if tg_table_name in ('paddy_purchases', 'sales') then
    if tg_op = 'INSERT' then
      new.paid_at := case when new.paid then now() end;
    elsif new.paid and not old.paid then
      new.paid_at := now();
    elsif not new.paid then
      new.paid_at := null;
    else
      new.paid_at := old.paid_at;
    end if;
  end if;

  if tg_table_name = 'paddy_purchases' then
    amt := round((new.gross_kg - new.deduction_kg) * new.price_per_kg)::bigint - coalesce(new.advance_rp, 0);
    if tg_op = 'INSERT' then
      new.pay_ok_at := null; new.pay_ok_by := null;
      if new.paid and v_limit is not null and amt > v_limit and not boss then
        raise exception 'Pembayaran di atas batas perlu persetujuan pemilik.' using errcode = '42501', hint = 'needs_ok';
      end if;
    else
      if new.pay_ok_at is distinct from old.pay_ok_at then
        if old.pay_ok_at is not null or new.pay_ok_at is null or not boss or old.deleted_at is not null then
          raise exception 'Hanya pemilik yang bisa menyetujui pembayaran.' using errcode = '42501';
        end if;
        new.pay_ok_at := now(); new.pay_ok_by := auth.uid();
      end if;
      if new.paid and not old.paid and v_limit is not null and amt > v_limit and not boss and new.pay_ok_at is null then
        raise exception 'Pembayaran di atas batas perlu persetujuan pemilik.' using errcode = '42501', hint = 'needs_ok';
      end if;
    end if;
  elsif tg_table_name in ('advances', 'expenses') then
    if tg_op = 'INSERT' then
      if v_limit is not null and new.amount_rp > v_limit and not boss
         and (tg_table_name = 'expenses' or new.kind = 'give') then
        new.approved_at := null; new.approved_by := null;   -- waits for the owner
      else
        new.approved_at := now(); new.approved_by := auth.uid();
      end if;
    elsif new.approved_at is distinct from old.approved_at or new.approved_by is distinct from old.approved_by then
      if old.approved_at is not null or new.approved_at is null or not boss or old.deleted_at is not null then
        raise exception 'Hanya pemilik yang bisa menyetujui.' using errcode = '42501';
      end if;
      new.approved_at := now(); new.approved_by := auth.uid();
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.money_stamp() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['paddy_purchases', 'sales', 'advances', 'expenses'] loop
    execute format('drop trigger if exists money on public.%I', t);
    -- named so it runs after "locked" and before "z_touch"
    execute format('create trigger money before insert or update on public.%I for each row execute function public.money_stamp()', t);
  end loop;
end $$;

-- The locked rule also lets the server-set stamps move (money_stamp decides who may move them).
create or replace function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  skip text[] := array['deleted_at', 'paid', 'updated_at', 'net_kg', 'total_rp', 'paid_at', 'pay_ok_at', 'pay_ok_by', 'approved_at', 'approved_by'];
  o jsonb := to_jsonb(old) - skip;
  n jsonb := to_jsonb(new) - skip;
begin
  -- a mill removed for good (outside the app) clears advances.mill_id by itself
  if tg_table_name = 'advances' and current_user <> 'authenticated' and new.mill_id is null then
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
revoke execute on function public.only_hide_or_pay() from public, anon, authenticated;
drop trigger if exists locked on public.cash_counts;
create trigger locked before update on public.cash_counts for each row execute function public.only_hide_or_pay();

-- Advances waiting for the owner do not count yet.
create or replace function public.advance_left(p_farmer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end)
                   from public.advances a where a.farmer_id = p_farmer and a.deleted_at is null
                     and (a.kind = 'repay' or a.approved_at is not null)), 0)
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
  where a.deleted_at is null and (a.kind = 'repay' or a.approved_at is not null)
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

-- Hiding an advance that is still waiting for the owner (a "no") is always fine.
create or replace function public.check_unadvance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and old.kind = 'give' and old.approved_at is not null then
    perform pg_advisory_xact_lock(hashtext('advance:' || old.farmer_id));
    if public.advance_left(old.farmer_id) - old.amount_rp < 0 then
      raise exception 'Kasbon ini sudah dibayar sebagian. Catat pengembaliannya saja.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.check_unadvance() from public, anon, authenticated;

-- Approving an advance takes the same lock, so it cannot race a purchase or a repayment.
create or replace function public.lock_farmer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.approved_at is distinct from old.approved_at then
    perform pg_advisory_xact_lock(hashtext('advance:' || old.farmer_id));
  end if;
  return new;
end $$;
revoke execute on function public.lock_farmer() from public, anon, authenticated;
drop trigger if exists farmer_lock on public.advances;
create trigger farmer_lock before update on public.advances for each row execute function public.lock_farmer();

-- ---------------------------------------------------------------- who may change what (replaced)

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
  elsif tg_table_name = 'cash_counts' then
    if new.deleted_at is distinct from old.deleted_at and not public.has_mill_role(old.mill_id, '{owner}') then
      raise exception 'Hanya pemilik yang bisa menghapus hitungan kas.' using errcode = '42501';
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
  elsif tg_table_name = 'mills' then
    if new.need_photo is distinct from old.need_photo and not public.is_org_owner(old.org_id) then
      raise exception 'Hanya pemilik yang bisa mengubah ini.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.guard_update() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['cash_counts'] loop
    execute format('drop trigger if exists stamp on public.%I', t);
    execute format('create trigger stamp before insert on public.%I for each row execute function public.stamp_created_by()', t);
    execute format('drop trigger if exists guard on public.%I', t);
    execute format('create trigger guard before update on public.%I for each row execute function public.guard_update()', t);
    execute format('drop trigger if exists audit on public.%I', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
    execute format('drop trigger if exists z_touch on public.%I', t);
    execute format('create trigger z_touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('drop trigger if exists limits on public.%I', t);
    execute format('create trigger limits before insert on public.%I for each row execute function public.limit_rows()', t);
  end loop;
end $$;

-- Floods: cash counts too (50 per mill per 24 hours).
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
  elsif tg_table_name = 'cash_counts' and app then
    perform pg_advisory_xact_lock(hashtext('cashlimit:' || new.mill_id));
    select count(*) into n from public.cash_counts where mill_id = new.mill_id and updated_at > now() - interval '24 hours';
    if n >= 50 then raise exception 'Terlalu banyak hitungan kas dalam 24 jam.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.limit_rows() from public, anon, authenticated;

-- ---------------------------------------------------------------- scale photos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scale', 'scale', false, 400000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 400000, allowed_mime_types = array['image/jpeg'];

-- "<mill id>/<purchase id>.jpg" -> the mill id, or null for any other name.
create or replace function public.scale_mill(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    then split_part(p_name, '/', 1)::uuid end
$$;
revoke execute on function public.scale_mill(text) from public, anon;
grant execute on function public.scale_mill(text) to authenticated;

drop policy if exists scale_add on storage.objects;
create policy scale_add on storage.objects for insert to authenticated
  with check (bucket_id = 'scale' and public.scale_mill(name) in (select public.my_mill_ids('{owner,manager,clerk}')));
drop policy if exists scale_read on storage.objects;
create policy scale_read on storage.objects for select to authenticated
  using (bucket_id = 'scale' and public.scale_mill(name) in (select public.my_mill_ids('{owner,manager,clerk,accountant,viewer}')));
-- No update or delete rules: a photo, once sent, cannot be swapped or removed from the app.

-- A purchase's photo must be the one sent for it; a mill can require one.
create or replace function public.check_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.photo is not null then
    if new.photo <> new.mill_id::text || '/' || new.id::text || '.jpg'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'scale' and o.name = new.photo) then
      raise exception 'Foto timbangan belum terkirim.' using errcode = 'P0001', hint = 'no_photo';
    end if;
  elsif current_setting('role', true) = 'authenticated'
        and exists (select 1 from public.mills m where m.id = new.mill_id and m.need_photo) then
    raise exception 'Pabrik ini wajib foto timbangan.' using errcode = 'P0001', hint = 'need_photo';
  end if;
  return new;
end $$;
revoke execute on function public.check_photo() from public, anon, authenticated;
drop trigger if exists photo on public.paddy_purchases;
create trigger photo before insert on public.paddy_purchases for each row execute function public.check_photo();

-- ---------------------------------------------------------------- change history for the owner

create or replace function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := coalesce(to_jsonb(new), to_jsonb(old));
  v_org uuid;
begin
  v_org := case
    when tg_table_name = 'organizations' then (r ->> 'id')::uuid
    when r ? 'org_id' then (r ->> 'org_id')::uuid
    when r ? 'mill_id' then (select m.org_id from public.mills m where m.id = (r ->> 'mill_id')::uuid)
  end;
  insert into public.audit_log (table_name, row_id, action, before, after, org_id)
  values (
    tg_table_name,
    coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'), (to_jsonb(new) ->> 'org_id'))::uuid,
    tg_op,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end,
    v_org
  );
  return coalesce(new, old);
end $$;
revoke execute on function public.write_audit() from public, anon, authenticated;

update public.audit_log a set org_id = coalesce(
    case when a.table_name = 'organizations' then a.row_id end,
    (coalesce(a.after, a.before) ->> 'org_id')::uuid,
    (select m.org_id from public.mills m where m.id = (coalesce(a.after, a.before) ->> 'mill_id')::uuid))
  where a.org_id is null;
create index if not exists audit_org_at on public.audit_log (org_id, at desc);

-- Only these fields are shown: amounts and what changed, never phone numbers, villages or notes.
create or replace view public.activity with (security_barrier) as
select a.id, a.org_id, a.table_name, a.row_id, a.action, a.at, a.user_id, lower(u.email) as email,
  (select jsonb_object_agg(k, coalesce(a.after, a.before) -> k)
     from unnest(array['mill_id', 'farmer_id', 'buyer_id', 'item', 'kind', 'kg', 'gross_kg', 'deduction_kg',
                       'price_per_kg', 'amount_rp', 'total_rp', 'advance_rp', 'paddy_kg', 'rice_kg', 'counted_rp',
                       'expected_rp', 'role', 'email', 'name', 'plate', 'paid']) k
     where coalesce(a.after, a.before) ? k) as fields,
  (select array_agg(k order by k) from jsonb_object_keys(coalesce(a.after, '{}'::jsonb)) k
     where a.action = 'UPDATE' and k not in ('updated_at')
       and k in ('deleted_at', 'paid', 'done_at', 'closed_at', 'approved_at', 'pay_ok_at', 'last_service_on',
                 'name', 'role', 'milling_cost_per_kg', 'byproduct_per_kg', 'hpp_per_kg', 'het_per_kg',
                 'capacity_t_day', 'need_photo', 'approve_over_rp', 'phone', 'village', 'service_every_days')
       and (a.before -> k) is distinct from (a.after -> k)) as changed
from public.audit_log a
left join auth.users u on u.id = a.user_id
where a.org_id in (select public.my_org_ids('{owner}'))
  and a.table_name <> 'tax_settings';
revoke all on public.activity from anon, public, authenticated;
grant select on public.activity to authenticated;

-- Staff names (their email) for the people who see reports about them.
create or replace view public.org_people with (security_barrier) as
select distinct u.id as user_id, m.org_id, lower(u.email) as email
from public.memberships m
join auth.users u on lower(u.email) = m.email
where m.org_id in (select public.my_org_ids('{owner,manager,accountant}'));
revoke all on public.org_people from anon, public, authenticated;
grant select on public.org_people to authenticated;
