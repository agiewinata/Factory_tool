-- File 11: cash or bank transfer, payments in parts, and the owner's no.
-- Only cash goes in or out of the cash box, so every payment says how it was paid. Payments from before this file count as cash.

alter table public.paddy_purchases add column paid_how text constraint buy_paid_how check (paid_how in ('cash', 'transfer'));
alter table public.sales add column paid_how text constraint sale_paid_how check (paid_how in ('cash', 'transfer'));
alter table public.expenses add column how text not null default 'cash' constraint exp_how check (how in ('cash', 'transfer'));
alter table public.advances add column how text not null default 'cash' constraint adv_how check (how in ('cash', 'transfer'));

-- The owner may also say no to paying a purchase, with the reason, until they say yes after all.
alter table public.paddy_purchases
  add column pay_no_why text constraint buy_no_why check (length(trim(pay_no_why)) between 1 and 200),
  add column pay_no_at timestamptz,
  add column pay_no_by uuid;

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
    select mill_id, paid, deleted_at, pay_ok_at, pay_no_why, total_rp - advance_rp as due into r from public.paddy_purchases where id = new.purchase_id for update;
  else
    select mill_id, paid, deleted_at, null::timestamptz as pay_ok_at, null::text as pay_no_why, total_rp as due into r from public.sales where id = new.sale_id for update;
  end if;
  if r.mill_id is null or r.mill_id <> new.mill_id or r.deleted_at is not null then
    raise exception 'Nota tidak ditemukan di pabrik ini.' using errcode = 'P0001';
  end if;
  if r.paid then
    raise exception 'Nota ini sudah lunas.' using errcode = 'P0001';
  end if;
  select m.org_id, o.approve_over_rp into v_org, v_limit from public.mills m join public.organizations o on o.id = m.org_id where m.id = new.mill_id;
  if r.pay_no_why is not null and current_setting('role', true) = 'app_user' then -- also for the owner: first a yes, then the money
    raise exception 'Pemilik bilang jangan dibayar dulu.' using errcode = '42501', hint = 'said_no';
  end if;
  if new.purchase_id is not null and current_setting('role', true) = 'app_user' and not public.is_org_owner(v_org)
     and r.pay_ok_at is null and v_limit is not null and r.due > v_limit then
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

-- ---------------------------------------------------------------- the owner's yes and no

-- Is there a newer count of this mill's cash box than this moment?
create function public.counted_since(p_mill uuid, p_moment timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cash_counts where mill_id = p_mill and created_at > p_moment and deleted_at is null)
$$;

-- The time of the owner's yes. It is given once, and can be taken back in the first five minutes, for a slip of the finger:
-- as long as nothing was paid with it (`closed`) and the cash was not counted since.
create function public.stamp_yes(boss boolean, was timestamptz, wants timestamptz, closed boolean, p_mill uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin
  if wants is not distinct from was then return was; end if;
  if not boss then
    raise exception 'Hanya pemilik yang bisa menyetujui.' using errcode = '42501';
  end if;
  if closed or (was is not null and (wants is not null or was < now() - interval '5 minutes' or public.counted_since(p_mill, was))) then
    raise exception 'Persetujuan ini tidak bisa diubah lagi.' using errcode = 'P0001';
  end if;
  return case when wants is not null then now() end;
end $$;

-- The same as in file 7, now with the owner's no to a payment, and a yes that can be taken back for a few minutes.
create or replace function public.money_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  app boolean := current_setting('role', true) = 'app_user';
  v_org uuid;
  v_limit bigint;
  boss boolean;
  over boolean;
  n jsonb := to_jsonb(new);
begin
  if tg_table_name = 'advances' then v_org := new.org_id;
  else select m.org_id into v_org from public.mills m where m.id = (n ->> 'mill_id')::uuid; end if;
  select approve_over_rp into v_limit from public.organizations where id = v_org;
  boss := not app or public.is_org_owner(v_org);

  -- when it was paid, set by the server only
  if tg_table_name in ('paddy_purchases', 'sales') then
    if not new.paid then new.paid_at := null;
    elsif tg_op = 'UPDATE' and old.paid then new.paid_at := old.paid_at;
    else new.paid_at := now();
    end if;
  end if;

  if tg_table_name = 'paddy_purchases' then
    over := v_limit is not null and round((new.gross_kg - new.deduction_kg) * new.price_per_kg)::bigint - coalesce(new.advance_rp, 0) > v_limit;
    if tg_op = 'INSERT' then
      new.pay_ok_at := null; new.pay_ok_by := null;
      new.pay_no_why := null; new.pay_no_at := null; new.pay_no_by := null;
    else
      new.pay_ok_at := public.stamp_yes(boss, old.pay_ok_at, new.pay_ok_at, old.deleted_at is not null or old.paid, new.mill_id);
      new.pay_ok_by := case when new.pay_ok_at is not distinct from old.pay_ok_at then old.pay_ok_by when new.pay_ok_at is not null then auth.uid() end;
      if new.pay_no_why is distinct from old.pay_no_why and (not boss or old.paid or old.deleted_at is not null) then
        raise exception 'Hanya pemilik yang bisa menolak pembayaran.' using errcode = '42501';
      end if;
      if new.pay_ok_at is not null then new.pay_no_why := null; end if; -- a yes takes the no away
      if new.pay_no_why is null then new.pay_no_at := null; new.pay_no_by := null;
      elsif new.pay_no_why is distinct from old.pay_no_why then new.pay_no_at := now(); new.pay_no_by := auth.uid();
      else new.pay_no_at := old.pay_no_at; new.pay_no_by := old.pay_no_by;
      end if;
    end if;
    if app and new.paid and new.pay_no_why is not null and not old.paid then -- also for the owner: first a yes, then the money
      raise exception 'Pemilik bilang jangan dibayar dulu.' using errcode = '42501', hint = 'said_no';
    end if;
    if new.paid and (tg_op = 'INSERT' or not old.paid) and not boss and new.pay_ok_at is null and over then
      raise exception 'Pembayaran di atas batas perlu persetujuan pemilik.' using errcode = '42501', hint = 'needs_ok';
    end if;
  elsif tg_table_name in ('advances', 'expenses') then
    if tg_op = 'UPDATE' then
      new.approved_at := public.stamp_yes(boss, old.approved_at, new.approved_at, old.deleted_at is not null or n ->> 'kind' = 'repay', new.mill_id);
      new.approved_by := case when new.approved_at is not distinct from old.approved_at then old.approved_by when new.approved_at is not null then auth.uid() end;
    elsif v_limit is not null and new.amount_rp > v_limit and not boss and n ->> 'kind' <> 'repay' then
      new.approved_at := null; new.approved_by := null; -- waits for the owner
    else
      new.approved_at := now(); new.approved_by := auth.uid();
    end if;
  end if;
  return new;
end $$;

-- The same as in file 7, also when the owner takes back their yes: an advance that was already partly paid back stays.
create or replace function public.check_unadvance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.kind = 'give' and old.approved_at is not null and old.deleted_at is null and (new.deleted_at is not null or new.approved_at is null) then
    perform pg_advisory_xact_lock(hashtext('advance:' || old.farmer_id));
    if public.advance_left(old.farmer_id) - old.amount_rp < 0 then
      raise exception 'Kasbon ini sudah dibayar sebagian. Catat pengembaliannya saja.' using errcode = 'P0001';
    end if;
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
