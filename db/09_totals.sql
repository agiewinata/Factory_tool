-- File 9: sums and lists the app reads. Except for mill_stock they run with the database owner's rights
-- (faster, and they can add up rows the person may not see one by one), so each one filters by itself
-- to the companies and mills of the person asking. security_barrier keeps that filter first.

-- Stock is never typed in: it is added up from what came in and went out.
create view public.mill_stock with (security_invoker = on) as
select mill_id, item, sum(kg)::numeric(12,1) as kg from (
  select mill_id, 'paddy' as item, net_kg as kg from public.paddy_purchases where deleted_at is null
  union all select mill_id, 'paddy', -paddy_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'rice', rice_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'broken', broken_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'bran', bran_kg from public.milling_runs where deleted_at is null
  union all select mill_id, 'husk', husk_kg from public.milling_runs where deleted_at is null
  union all select mill_id, item, -kg from public.sales where deleted_at is null
  union all select mill_id, item, kg from public.stock_adjustments where deleted_at is null
) moves group by mill_id, item;

-- What each farmer still owes, counting purchases at every mill (also ones a gate clerk of one mill cannot read).
create view public.advance_balance with (security_barrier) as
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

-- How much of each order was delivered, also for the operator, who may not read the sales themselves.
create view public.order_status with (security_barrier) as
select o.id as order_id, o.mill_id,
  coalesce(sum(s.kg) filter (where s.deleted_at is null), 0)::numeric(12,1) as delivered_kg
from public.orders o
left join public.sales s on s.order_id = o.id
where o.deleted_at is null
  and o.mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'))
group by o.id, o.mill_id;

-- Sales per month in Jakarta time, this year and last, for the tax sums.
create view public.monthly_turnover with (security_barrier) as
select m.org_id,
       to_char(s.created_at at time zone 'Asia/Jakarta', 'YYYY-MM') as month,
       sum(s.total_rp)::bigint as total_rp,
       coalesce(sum(s.total_rp) filter (where s.item in ('bran', 'husk')), 0)::bigint as other_rp
from public.sales s
join public.mills m on m.id = s.mill_id
where s.deleted_at is null
  and s.mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}'))
  and s.created_at >= (date_trunc('year', now() at time zone 'Asia/Jakarta') - interval '1 year') at time zone 'Asia/Jakarta'
group by m.org_id, 2;

-- Who added, hid or changed what, for the owner only: amounts and which parts changed, never phone
-- numbers, villages or notes.
create view public.activity with (security_barrier) as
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

-- Staff names (their email), for the people who see reports about them.
create view public.org_people with (security_barrier) as
select distinct u.id as user_id, m.org_id, lower(u.email) as email
from public.memberships m
join auth.users u on lower(u.email) = m.email
where m.org_id in (select public.my_org_ids('{owner,manager,accountant}'));

grant select on public.mill_stock, public.advance_balance, public.order_status, public.monthly_turnover, public.activity, public.org_people to app_user;
