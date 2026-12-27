-- File 7: farmer advances, the owner's approval, and the cash box.

-- ---------------------------------------------------------------- advances

-- What a farmer still owes, from every record in the database. Advances still waiting for the owner do not count.
create function public.advance_left(p_farmer uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end)
                   from public.advances a where a.farmer_id = p_farmer and a.deleted_at is null
                     and (a.kind = 'repay' or a.approved_at is not null)), 0)
       - coalesce((select sum(p.advance_rp) from public.paddy_purchases p
                   where p.farmer_id = p_farmer and p.advance_rp > 0 and p.deleted_at is null), 0)
$$;

-- A purchase never takes off more than the farmer still owes. If two phones with no signal both took
-- the advance off, the second is lowered instead of refused, so no purchase is ever lost.
create function public.cap_advance() returns trigger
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
create function public.check_repay() returns trigger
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

-- Hiding an advance that was already partly paid back would leave a farmer owing less than nothing.
-- Hiding one that still waits for the owner (a "no") is always fine.
create function public.check_unadvance() returns trigger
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

-- Approving an advance takes the same lock as the three above, so none of them can get in each other's way.
create function public.lock_farmer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.approved_at is distinct from old.approved_at then
    perform pg_advisory_xact_lock(hashtext('advance:' || old.farmer_id));
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- approvals and payment times

-- Above the company's limit (approve_over_rp), an advance or expense waits until the owner says yes, and
-- a purchase can only be paid after the owner's yes. The times and names are set here, never by the app.
create function public.money_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  app boolean := current_setting('role', true) = 'app_user';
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

-- ---------------------------------------------------------------- the cash box

-- What should be in the box: the last count, plus money in, minus money out since then. Everything paid
-- counts as cash. The parts are kept, so the owner can see each one. The first count has nothing to compare with.
create function public.cash_expected() returns trigger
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
