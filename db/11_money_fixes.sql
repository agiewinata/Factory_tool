-- File 11: cash or bank transfer, and writing a wrong record down again.

-- ---------------------------------------------------------------- cash or transfer

-- Only cash goes in or out of the cash box, so every payment says how it was paid. Payments from before this file count as cash.
alter table public.paddy_purchases add column paid_how text constraint buy_paid_how check (paid_how in ('cash', 'transfer'));
alter table public.sales add column paid_how text constraint sale_paid_how check (paid_how in ('cash', 'transfer'));
alter table public.expenses add column how text not null default 'cash' constraint exp_how check (how in ('cash', 'transfer'));
alter table public.advances add column how text not null default 'cash' constraint adv_how check (how in ('cash', 'transfer'));

-- ---------------------------------------------------------------- a record that was typed wrongly

-- The right record names the wrong one it takes the place of. Each wrong record is replaced once.
alter table public.paddy_purchases add column replaces uuid references public.paddy_purchases;
alter table public.milling_runs add column replaces uuid references public.milling_runs;
alter table public.sales add column replaces uuid references public.sales;
create unique index buy_replaces on public.paddy_purchases (replaces) where replaces is not null;
create unique index run_replaces on public.milling_runs (replaces) where replaces is not null;
create unique index sale_replaces on public.sales (replaces) where replaces is not null;

-- Hides the wrong record in the same step as the right one is saved, so there is never both or neither.
-- The right one keeps the time of the wrong one. Runs before all other checks ("a_replace").
create function public.replace_wrong() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_when timestamptz;
begin
  if new.replaces is null then return new; end if;
  if current_setting('role', true) = 'app_user' and not public.has_mill_role(new.mill_id, '{owner,manager}') then
    raise exception 'Hanya pemilik atau manajer yang bisa memperbaiki catatan ini.' using errcode = '42501';
  end if;
  execute format('update public.%I set deleted_at = now() where id = $1 and mill_id = $2 and deleted_at is null returning created_at', tg_table_name)
    into v_when using new.replaces, new.mill_id;
  if v_when is null then
    raise exception 'Catatan yang salah sudah dihapus atau sudah diperbaiki.' using errcode = 'P0001';
  end if;
  new.created_at := v_when;
  return new;
end $$;

-- How it was paid is written down together with "paid", and only then. A record that was already paid when it was written
-- down again keeps the time of that payment, so the cash box does not count the money twice.
-- Runs after "money", which fills in the time of a new payment ("paid_how").
create function public.stamp_paid_how() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_paid_at timestamptz;
begin
  if not new.paid then new.paid_how := null;
  elsif tg_op = 'UPDATE' and old.paid then new.paid_how := old.paid_how;
  else new.paid_how := coalesce(new.paid_how, 'cash');
  end if;
  if tg_op = 'INSERT' and new.paid and new.replaces is not null then
    execute format('select paid_at from public.%I where id = $1', tg_table_name) into v_paid_at using new.replaces;
    new.paid_at := coalesce(v_paid_at, new.paid_at);
  end if;
  return new;
end $$;

create trigger a_replace before insert on public.paddy_purchases for each row execute function public.replace_wrong();
create trigger a_replace before insert on public.milling_runs for each row execute function public.replace_wrong();
create trigger a_replace before insert on public.sales for each row execute function public.replace_wrong();
create trigger paid_how before insert or update on public.paddy_purchases for each row execute function public.stamp_paid_how();
create trigger paid_how before insert or update on public.sales for each row execute function public.stamp_paid_how();

-- The same as in file 5: a record is hidden or paid, never rewritten. New: how it was paid belongs to paying.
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

-- ---------------------------------------------------------------- the cash box

-- The same as in file 7, now without bank transfers: the last count, plus cash in, minus cash out since then.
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
    where mill_id = new.mill_id and paid and deleted_at is null and paid_at > v_since and coalesce(paid_how, 'cash') = 'cash';
  select coalesce(sum(total_rp - advance_rp), 0) into b_out from public.paddy_purchases
    where mill_id = new.mill_id and paid and deleted_at is null and paid_at > v_since and coalesce(paid_how, 'cash') = 'cash';
  select coalesce(sum(amount_rp), 0) into e_out from public.expenses
    where mill_id = new.mill_id and how = 'cash' and deleted_at is null and approved_at > v_since;
  select coalesce(sum(amount_rp) filter (where kind = 'give'), 0), coalesce(sum(amount_rp) filter (where kind = 'repay'), 0)
    into a_out, r_in from public.advances
    where mill_id = new.mill_id and how = 'cash' and deleted_at is null and approved_at > v_since;
  new.since := v_since;
  new.parts := jsonb_build_object('opening', last.counted_rp, 'sales', s_in, 'repaid', r_in,
                                  'paddy', b_out, 'expenses', e_out, 'advances', a_out);
  new.expected_rp := last.counted_rp + s_in + r_in - b_out - e_out - a_out;
  return new;
end $$;
