-- File 18: two small things that staff missed. Each view gives just that, and nothing else of the records it comes from.

-- Who an order is for, also for the operator: the names of buyers with an order, never a phone number or what they owe.
create view public.buyer_names with (security_barrier) as
select id, mill_id, name from public.buyers b
where deleted_at is null and (
  mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}'))
  or mill_id in (select public.my_mill_ids('{operator}'))
    and exists (select from public.orders o where o.buyer_id = b.id and o.deleted_at is null)
);
create index orders_buyer on public.orders (buyer_id) where deleted_at is null;

-- The rice of the last day for the gate clerk: when and how many kilos, without yield, quality, farmer or money.
-- Whoever may read the milling results themselves gets nothing here, so the app never counts a result twice.
create view public.rice_today with (security_barrier) as
select mill_id, created_at, rice_kg from public.milling_runs
where deleted_at is null and created_at >= now() - interval '1 day'
  and mill_id in (select public.my_mill_ids('{clerk}') except select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'));

grant select on public.buyer_names, public.rice_today to app_user;
