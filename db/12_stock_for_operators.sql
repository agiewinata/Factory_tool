-- File 12: the same stock for everyone who may see it.

-- The same sums as in file 9. They used to leave out what the person asking may not read one by one, so an operator, who sees
-- no purchases and sales, got a stock below zero. Now it adds up everything, for the people who may see the stock (only kilos, no money).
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
