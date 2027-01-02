-- File 25: the sums of files 11 to 17, now with jasa giling and old bills in them.

-- The same stock as in file 17. Somebody else's paddy is never in it, only what the mill may keep: the rice that is its fee, and the bran and
-- husk when those stay here. Fewer kilos than agreed come out of the mill's own rice.
create or replace view public.mill_stock with (security_barrier) as
select mill_id, item, sum(kg)::numeric(12,1) as kg from (
  select mill_id, 'paddy' as item, sum(net_kg) as kg from public.paddy_purchases where deleted_at is null group by mill_id
  union all
  select r.mill_id, part.item, part.kg from (
    select mill_id, sum(paddy_kg) as paddy, sum(rice_kg) as rice, sum(broken_kg) as broken, sum(bran_kg) as bran, sum(husk_kg) as husk
    from public.milling_runs where deleted_at is null group by mill_id
  ) r cross join lateral (values ('paddy', -r.paddy), ('rice', r.rice), ('broken', r.broken), ('bran', r.bran), ('husk', r.husk)) part (item, kg)
  union all
  select r.mill_id, part.item, part.kg from (
    select mill_id, sum(kept_kg) as rice, sum(broken_kg) filter (where extras = 'mill') as broken, sum(bran_kg) filter (where extras = 'mill') as bran, sum(husk_kg) filter (where extras = 'mill') as husk
    from public.toll_sums group by mill_id
  ) r cross join lateral (values ('rice', r.rice), ('broken', r.broken), ('bran', r.bran), ('husk', r.husk)) part (item, kg) where part.kg is not null
  union all
  select mill_id, item, -sum(kg) from public.sales where deleted_at is null group by mill_id, item
  union all
  select mill_id, item, sum(kg) from public.stock_adjustments where deleted_at is null group by mill_id, item
) moves
where mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'))
group by mill_id, item;

-- The same as in file 13. A fee for milling is turnover too, and not for rice, so it counts with the bran and husk.
create or replace view public.monthly_turnover with (security_invoker = on) as
select mill_id, to_char(at at time zone 'Asia/Jakarta', 'YYYY-MM') as month, sum(rp)::bigint as total_rp, coalesce(sum(rp) filter (where other), 0)::bigint as other_rp
from (
  select mill_id, created_at as at, total_rp as rp, item in ('bran', 'husk') as other from public.sales where deleted_at is null
  union all
  select mill_id, created_at, fee_rp, true from public.toll_results where fee_rp > 0
) income
where at >= (date_trunc('year', now() at time zone 'Asia/Jakarta') - interval '1 year') at time zone 'Asia/Jakarta'
group by mill_id, 2;

-- The same as in file 11, now as one list of what went in and out of the cash box since the last count.
create or replace function public.cash_expected() returns trigger
language plpgsql security definer set search_path = '' as $$
declare last record;
begin
  perform pg_advisory_xact_lock(hashtext('cash:' || new.mill_id));
  new.created_at := now();
  select created_at, counted_rp into last from public.cash_counts where mill_id = new.mill_id and deleted_at is null order by created_at desc limit 1;
  -- The first count only sets what is in the box.
  new.since := last.created_at; new.expected_rp := null; new.parts := null;
  if last.created_at is null then return new; end if;
  select jsonb_build_object('opening', last.counted_rp) || jsonb_object_agg(part, abs(rp)), last.counted_rp + sum(rp) into new.parts, new.expected_rp from (
    select 'sales' as part, coalesce(sum(total_rp), 0) as rp from public.sales
      where mill_id = new.mill_id and paid and deleted_at is null and paid_at > last.created_at and coalesce(paid_how, 'cash') = 'cash'
    union all select 'paddy', -coalesce(sum(total_rp - advance_rp), 0) from public.paddy_purchases
      where mill_id = new.mill_id and paid and deleted_at is null and paid_at > last.created_at and coalesce(paid_how, 'cash') = 'cash'
    union all select 'expenses', -coalesce(sum(amount_rp), 0) from public.expenses
      where mill_id = new.mill_id and how = 'cash' and deleted_at is null and approved_at > last.created_at
    union all select case k when 'give' then 'advances' else 'repaid' end, coalesce(sum(case kind when 'give' then -amount_rp else amount_rp end), 0) from unnest(array['give', 'repay']) k
      left join public.advances on kind = k and mill_id = new.mill_id and how = 'cash' and deleted_at is null and approved_at > last.created_at group by k
    union all select 'toll', coalesce(sum(amount_rp), 0) from public.toll_fees
      where mill_id = new.mill_id and how = 'cash' and deleted_at is null and paid_at > last.created_at
    union all select 'oldIn', coalesce(sum(amount_rp), 0) from public.debts
      where mill_id = new.mill_id and paid and paid_how = 'cash' and deleted_at is null and paid_at > last.created_at and buyer_id is not null
    union all select 'oldOut', -coalesce(sum(amount_rp), 0) from public.debts
      where mill_id = new.mill_id and paid and paid_how = 'cash' and deleted_at is null and paid_at > last.created_at and farmer_id is not null
  ) moves;
  return new;
end $$;

-- The same history as in file 9, with the words of the new tables. Still never phone numbers, villages or notes.
create or replace view public.activity with (security_barrier) as
select a.id, a.org_id, a.table_name, a.row_id, a.action, a.at, a.user_id, lower(u.email) as email,
  (select jsonb_object_agg(k, coalesce(a.after, a.before) -> k)
     from unnest(array['mill_id', 'farmer_id', 'buyer_id', 'item', 'kind', 'kg', 'gross_kg', 'deduction_kg',
                       'price_per_kg', 'amount_rp', 'total_rp', 'advance_rp', 'paddy_kg', 'rice_kg', 'counted_rp',
                       'expected_rp', 'role', 'email', 'name', 'plate', 'paid', 'owner_id', 'lot_id', 'code', 'taken_by', 'wet_kg', 'dry_kg', 'area_ha', 'limit_rp', 'pay_days', 'counts']) k
     where coalesce(a.after, a.before) ? k) as fields,
  (select array_agg(k order by k) from jsonb_object_keys(coalesce(a.after, '{}'::jsonb)) k
     where a.action = 'UPDATE' and k not in ('updated_at')
       and k in ('deleted_at', 'paid', 'done_at', 'closed_at', 'approved_at', 'pay_ok_at', 'last_service_on',
                 'name', 'role', 'milling_cost_per_kg', 'byproduct_per_kg', 'hpp_per_kg', 'het_per_kg',
                 'capacity_t_day', 'need_photo', 'approve_over_rp', 'phone', 'village', 'service_every_days', 'limit_rp', 'pay_days', 'terms_id', 'harvest_on', 'expected_kg')
       and (a.before -> k) is distinct from (a.after -> k)) as changed
from public.audit_log a
left join auth.users u on u.id = a.user_id
where a.org_id in (select public.my_org_ids('{owner}'))
  and a.table_name <> 'tax_settings';
