-- File 11: cash or bank transfer, and payments in parts.
-- Only cash goes in or out of the cash box, so every payment says how it was paid. Payments from before this file count as cash.

alter table public.paddy_purchases add column paid_how text constraint buy_paid_how check (paid_how in ('cash', 'transfer'));
alter table public.sales add column paid_how text constraint sale_paid_how check (paid_how in ('cash', 'transfer'));
alter table public.expenses add column how text not null default 'cash' constraint exp_how check (how in ('cash', 'transfer'));
alter table public.advances add column how text not null default 'cash' constraint adv_how check (how in ('cash', 'transfer'));

-- Part of a purchase or a sale, paid before the rest. The last part is not written here: then the record itself is marked paid.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  purchase_id uuid references public.paddy_purchases on delete cascade,
  sale_id uuid references public.sales on delete cascade,
  amount_rp bigint not null check (amount_rp > 0 and amount_rp <= 100000000000),
  how text not null default 'cash' check (how in ('cash', 'transfer')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint payment_of_one check (num_nonnulls(purchase_id, sale_id) = 1)
);
create index payments_mill_updated on public.payments (mill_id, updated_at);
create index payments_purchase on public.payments (purchase_id) where purchase_id is not null;
create index payments_sale on public.payments (sale_id) where sale_id is not null;

-- ---------------------------------------------------------------- who may do what

alter table public.payments enable row level security;
grant select, insert, update on public.payments to app_user;
create policy pay_read on public.payments for select to app_user
  using (mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')));
-- The same people as for marking a record paid: farmers by the owner or manager, buyers also by the accountant.
create policy pay_add on public.payments for insert to app_user
  with check (mill_id in (select public.my_mill_ids('{owner,manager}'))
    or (sale_id is not null and mill_id in (select public.my_mill_ids('{accountant}'))));
create policy pay_edit on public.payments for update to app_user
  using (mill_id in (select public.my_mill_ids('{owner,manager}')))
  with check (mill_id in (select public.my_mill_ids('{owner,manager}')));

-- ---------------------------------------------------------------- the checks

-- What was already paid of a purchase or sale, in parts.
create function public.paid_in_parts(p_record uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount_rp), 0)::bigint from public.payments
  where (purchase_id = p_record or sale_id = p_record) and deleted_at is null
$$;

-- A part is less than what is left, of a record at the same mill that is not paid yet. Above the owner's limit the owner
-- says yes first, the same as for the whole amount. The row is locked, so two people cannot pay the same part.
create function public.check_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_limit bigint;
  v_org uuid;
begin
  if tg_op = 'UPDATE' then
    if new.deleted_at is not null and old.deleted_at is null
       and (exists (select 1 from public.paddy_purchases where id = old.purchase_id and paid)
         or exists (select 1 from public.sales where id = old.sale_id and paid)) then
      raise exception 'Catatan ini sudah lunas. Batalkan lunasnya dulu.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  new.created_at := now(); -- the server's time: the cash box goes by it
  if new.purchase_id is not null then
    select mill_id, paid, deleted_at, pay_ok_at, total_rp - advance_rp as due into r from public.paddy_purchases where id = new.purchase_id for update;
  else
    select mill_id, paid, deleted_at, null::timestamptz as pay_ok_at, total_rp as due into r from public.sales where id = new.sale_id for update;
  end if;
  if r.mill_id is null or r.mill_id <> new.mill_id or r.deleted_at is not null then
    raise exception 'Nota tidak ditemukan di pabrik ini.' using errcode = 'P0001';
  end if;
  if r.paid then
    raise exception 'Nota ini sudah lunas.' using errcode = 'P0001';
  end if;
  select m.org_id, o.approve_over_rp into v_org, v_limit from public.mills m join public.organizations o on o.id = m.org_id where m.id = new.mill_id;
  if new.purchase_id is not null and current_setting('role', true) = 'app_user' and v_limit is not null and r.due > v_limit
     and r.pay_ok_at is null and not public.is_org_owner(v_org) then
    raise exception 'Pembayaran di atas batas perlu persetujuan pemilik.' using errcode = '42501', hint = 'needs_ok';
  end if;
  if new.amount_rp >= r.due - public.paid_in_parts(coalesce(new.purchase_id, new.sale_id)) then
    raise exception 'Jumlahnya harus kurang dari sisanya. Kalau sudah dibayar semua, tandai lunas.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- A record that was partly paid cannot disappear while its payments stay behind.
create function public.keep_paid_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and public.paid_in_parts(old.id) > 0 then
    raise exception 'Catatan ini sudah dibayar sebagian. Hapus pembayarannya dulu.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- How it was paid is written down together with "paid", and only then.
create function public.stamp_how() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not new.paid then new.paid_how := null;
  elsif tg_op = 'UPDATE' and old.paid then new.paid_how := old.paid_how;
  else new.paid_how := coalesce(new.paid_how, 'cash');
  end if;
  return new;
end $$;

-- The same as in file 5, with one more column that belongs to paying.
create or replace function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  skip text[] := array['deleted_at', 'paid', 'paid_how', 'updated_at', 'net_kg', 'total_rp', 'paid_at', 'pay_ok_at', 'pay_ok_by', 'approved_at', 'approved_by'];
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

create trigger how before insert or update on public.paddy_purchases for each row execute function public.stamp_how();
create trigger how before insert or update on public.sales for each row execute function public.stamp_how();
create trigger parts before update on public.paddy_purchases for each row execute function public.keep_paid_parts();
create trigger parts before update on public.sales for each row execute function public.keep_paid_parts();

create trigger stamp before insert on public.payments for each row execute function public.stamp_created_by();
create trigger z_touch before insert or update on public.payments for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.payments for each row execute function public.write_audit();
create trigger guard before update on public.payments for each row execute function public.guard_update();
create trigger locked before update on public.payments for each row execute function public.only_hide_or_pay();
create trigger money before insert or update on public.payments for each row execute function public.check_payment();

-- ---------------------------------------------------------------- the cash box

-- What should be in the box: the last count, plus cash in, minus cash out since then. Bank transfers never touch the box.
-- For a record that was paid in parts, "paid" stands for the last part only. The first count has nothing to compare with.
create or replace function public.cash_expected() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last record;
  v_since timestamptz;
  s_in bigint; r_in bigint; b_out bigint; e_out bigint; a_out bigint; s_part bigint; b_part bigint;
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
  select coalesce(sum(total_rp - public.paid_in_parts(id)), 0) into s_in from public.sales
    where mill_id = new.mill_id and paid and deleted_at is null and paid_at > v_since and coalesce(paid_how, 'cash') = 'cash';
  select coalesce(sum(total_rp - advance_rp - public.paid_in_parts(id)), 0) into b_out from public.paddy_purchases
    where mill_id = new.mill_id and paid and deleted_at is null and paid_at > v_since and coalesce(paid_how, 'cash') = 'cash';
  select coalesce(sum(amount_rp) filter (where sale_id is not null), 0), coalesce(sum(amount_rp) filter (where purchase_id is not null), 0)
    into s_part, b_part from public.payments
    where mill_id = new.mill_id and how = 'cash' and deleted_at is null and created_at > v_since;
  select coalesce(sum(amount_rp), 0) into e_out from public.expenses
    where mill_id = new.mill_id and how = 'cash' and deleted_at is null and approved_at > v_since;
  select coalesce(sum(amount_rp) filter (where kind = 'give'), 0), coalesce(sum(amount_rp) filter (where kind = 'repay'), 0)
    into a_out, r_in from public.advances
    where mill_id = new.mill_id and how = 'cash' and deleted_at is null and approved_at > v_since;
  new.since := v_since;
  new.parts := jsonb_build_object('opening', last.counted_rp, 'sales', s_in + s_part, 'repaid', r_in,
                                  'paddy', b_out + b_part, 'expenses', e_out, 'advances', a_out);
  new.expected_rp := last.counted_rp + s_in + s_part + r_in - b_out - b_part - e_out - a_out;
  return new;
end $$;
