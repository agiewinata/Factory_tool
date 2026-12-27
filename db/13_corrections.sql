-- File 13: the same stock for everyone who may see it, records that say which one they correct, and undoing a delete.

-- ---------------------------------------------------------------- stock

-- The same sums as in file 9. They used to leave out what the person asking may not read one by one, so the operator, who sees
-- no purchases and sales, got a stock far below zero. Now it adds up everything, for the people who may see the stock.
create or replace view public.mill_stock with (security_barrier) as
select mill_id, item, sum(kg)::numeric(12,1) as kg from (
  select mill_id, 'paddy' as item, net_kg as kg from public.paddy_purchases where deleted_at is null
  union all select mill_id, 'paddy', -paddy_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'rice', rice_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'broken', broken_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'bran', bran_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'husk', husk_kg from public.milling_runs where deleted_at is null
  union all select mill_id, item, -kg from public.sales where deleted_at is null
  union all select mill_id, item, kg from public.stock_adjustments where deleted_at is null
) moves
where mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'))
group by mill_id, item;
alter view public.mill_stock reset (security_invoker);

-- ---------------------------------------------------------------- a record that was typed wrongly

-- A wrong record is hidden and written down again. The right one points at it, so the list of changes can say
-- "corrected, 3.971 is now 3.970 kg" instead of "deleted". Each wrong record is replaced once.
create function public.check_fix() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hidden boolean;
begin
  if new.replaces is not null then
    execute format('select deleted_at is not null from public.%I where id = $1 and mill_id = $2', tg_table_name) into hidden using new.replaces, new.mill_id;
    if hidden is distinct from true then
      raise exception 'Catatan yang diperbaiki harus dihapus dulu.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['paddy_purchases', 'milling_runs', 'sales', 'expenses'] loop
    execute format('alter table public.%I add column replaces uuid', t);
    execute format('create unique index %I on public.%I (replaces) where replaces is not null', t || '_replaces', t);
    execute format('create trigger fix before insert on public.%I for each row execute function public.check_fix()', t);
  end loop;
end $$;

-- The right record in place of this one, if there is one.
create function public.is_replaced(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.paddy_purchases where replaces = p_id) or exists (select 1 from public.milling_runs where replaces = p_id)
      or exists (select 1 from public.sales where replaces = p_id) or exists (select 1 from public.expenses where replaces = p_id)
$$;

-- ---------------------------------------------------------------- undoing a delete

-- A delete can be undone in the first five minutes. Not a cash count or a payment, because later sums went on from there,
-- not what was taken off or paid back on an advance, and not a record that was already written down again.
create function public.may_undo_hide(p_table text, r jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_table not in ('cash_counts', 'payments') and (r ->> 'deleted_at')::timestamptz > now() - interval '5 minutes'
     and coalesce((r ->> 'advance_rp')::bigint, 0) = 0 and coalesce(r ->> 'kind', '') <> 'repay' and not public.is_replaced((r ->> 'id')::uuid)
$$;
grant execute on function public.may_undo_hide(text, jsonb) to app_user;

-- The same as in file 5: a record is hidden or paid, never rewritten. New: what belongs to paying since file 11, and the undo.
create or replace function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  skip text[] := array['deleted_at', 'paid', 'paid_how', 'updated_at', 'net_kg', 'total_rp', 'paid_at', 'pay_ok_at', 'pay_ok_by', 'pay_no_why', 'pay_no_at', 'pay_no_by', 'approved_at', 'approved_by'];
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
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at
     and not (new.deleted_at is null and public.may_undo_hide(tg_table_name, to_jsonb(old))) then
    raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- who changed what

-- The same as in file 9, with the names and numbers a sentence needs, and for a corrected record the right one (`fix`).
create or replace view public.activity with (security_barrier) as
select a.id, a.org_id, a.table_name, a.row_id, a.action, a.at, a.user_id, lower(u.email) as email,
  (select jsonb_object_agg(k, coalesce(a.after, a.before) -> k)
     from unnest(array['mill_id', 'farmer_id', 'buyer_id', 'purchase_id', 'sale_id', 'item', 'kind', 'kg', 'gross_kg', 'deduction_kg', 'moisture_pct',
                       'price_per_kg', 'amount_rp', 'total_rp', 'advance_rp', 'paddy_kg', 'rice_kg', 'counted_rp',
                       'expected_rp', 'role', 'email', 'name', 'plate', 'paid', 'paid_how', 'how', 'spent_on', 'pay_no_why', 'pay_ok_at', 'approved_at', 'deleted_at']) k
     where coalesce(a.after, a.before) ? k) as fields,
  (select array_agg(k order by k) from jsonb_object_keys(coalesce(a.after, '{}'::jsonb)) k
     where a.action = 'UPDATE' and k not in ('updated_at')
       and k in ('deleted_at', 'paid', 'done_at', 'closed_at', 'approved_at', 'pay_ok_at', 'pay_no_why', 'last_service_on',
                 'name', 'role', 'milling_cost_per_kg', 'byproduct_per_kg', 'hpp_per_kg', 'het_per_kg',
                 'capacity_t_day', 'need_photo', 'approve_over_rp', 'phone', 'village', 'service_every_days')
       and (a.before -> k) is distinct from (a.after -> k)) as changed,
  (select f.r from (
     select to_jsonb(p) as r from public.paddy_purchases p where a.table_name = 'paddy_purchases' and p.replaces = a.row_id
     union all select to_jsonb(m) from public.milling_runs m where a.table_name = 'milling_runs' and m.replaces = a.row_id
     union all select to_jsonb(s) from public.sales s where a.table_name = 'sales' and s.replaces = a.row_id
     union all select to_jsonb(e) from public.expenses e where a.table_name = 'expenses' and e.replaces = a.row_id) f limit 1) as fix
from public.audit_log a
left join auth.users u on u.id = a.user_id
where a.org_id in (select public.my_org_ids('{owner}'))
  and a.table_name <> 'tax_settings';
