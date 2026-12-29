-- File 17: the same stock, added up faster. Every phone asks for it once a minute, and it counts every record there ever was.

-- Each table is now read once, and from an index that holds the numbers, in place of five times the whole of milling_runs.
create index buys_stock on public.paddy_purchases (mill_id) include (net_kg) where deleted_at is null;
create index runs_stock on public.milling_runs (mill_id) include (paddy_kg, rice_kg, broken_kg, bran_kg, husk_kg) where deleted_at is null;
create index sales_stock on public.sales (mill_id, item) include (kg) where deleted_at is null;

create or replace view public.mill_stock with (security_barrier) as
select mill_id, item, sum(kg)::numeric(12,1) as kg from (
  select mill_id, 'paddy' as item, sum(net_kg) as kg from public.paddy_purchases where deleted_at is null group by mill_id
  union all
  select r.mill_id, part.item, part.kg from (
    select mill_id, sum(paddy_kg) as paddy, sum(rice_kg) as rice, sum(broken_kg) as broken, sum(bran_kg) as bran, sum(husk_kg) as husk
    from public.milling_runs where deleted_at is null group by mill_id
  ) r cross join lateral (values ('paddy', -r.paddy), ('rice', r.rice), ('broken', r.broken), ('bran', r.bran), ('husk', r.husk)) part (item, kg)
  union all
  select mill_id, item, -sum(kg) from public.sales where deleted_at is null group by mill_id, item
  union all
  select mill_id, item, sum(kg) from public.stock_adjustments where deleted_at is null group by mill_id, item
) moves
where mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'))
group by mill_id, item;
