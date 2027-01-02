-- File 19: a closer look at who sees what. Each rule below was wider than the job needs.

-- ---------------------------------------------------------------- one line for a new table

-- At most so many records of one mill in 24 hours, so a stolen staff login cannot fill the database. Counted by updated_at where
-- there is one, because the server sets it, and with a lock, so two requests at the same moment cannot both slip under it.
create function public.limit_day() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if current_setting('role', true) is distinct from 'app_user' then return new; end if;
  perform pg_advisory_xact_lock(hashtext(tg_table_name || ':' || new.mill_id));
  execute format('select count(*) from public.%I where mill_id = $1 and %I > now() - interval ''24 hours''', tg_table_name, tg_argv[1]) into n using new.mill_id;
  if n >= tg_argv[0]::int then raise exception 'Terlalu banyak catatan dalam 24 jam. Coba lagi besok.' using errcode = 'P0001'; end if;
  return new;
end $$;

-- Everything a new table with a mill_id needs: who reads, adds and changes, the stamps, the history and a limit per day.
-- p_fixed: a record is only hidden or paid, never rewritten (file 13).
create procedure public.protect(p_table text, p_read text, p_add text, p_change text, p_most int, p_fixed boolean default true)
language plpgsql set search_path = '' as $$
declare
  timed boolean := exists (select from pg_attribute where attrelid = ('public.' || p_table)::regclass and attname = 'updated_at');
  moved text := case when timed then 'updated_at' else 'created_at' end;
  r record;
begin
  execute format('alter table public.%I enable row level security', p_table);
  execute format('create index on public.%I (mill_id, %I)', p_table, moved);
  for r in select * from (values
    ('_read', 'select', 'using (%s)', p_read), ('_add', 'insert', 'with check (%s)', p_add), ('_edit', 'update', 'using (%1$s) with check (%1$s)', p_change)
  ) as v(name, verb, cond, roles) where roles is not null loop
    execute format('grant %s on public.%I to app_user', r.verb, p_table);
    execute format('create policy %I on public.%I for %s to app_user ' || format(r.cond, 'mill_id in (select public.my_mill_ids(%4$L))'), p_table || r.name, p_table, r.verb, r.roles);
  end loop;
  for r in select * from (values
    ('stamp',     'before insert',                    'stamp_created_by()', true),
    ('z_touch',   'before insert or update',          'touch_updated_at()', timed),
    ('audit',     'after insert or update or delete', 'write_audit()',      true),
    ('guard',     'before update',                    'guard_update()',     true),
    ('locked',    'before update',                    'only_hide_or_pay()', p_fixed),
    ('guard_new', 'before insert',                    'guard_insert()',     true),
    ('links',     'before insert or update',          'check_links()',      true),
    ('limits',    'before insert',                    format('limit_day(%L, %L)', p_most, moved), true)
  ) as v(name, moment, fn, wanted) where wanted loop
    execute format('create trigger %I %s on public.%I for each row execute function public.%s', r.name, r.moment, p_table, r.fn);
  end loop;
end $$;

-- The same limit on the tables that had none. A busy mill writes down some tens of these a day.
create trigger limits before insert on public.gate_visits for each row execute function public.limit_day('3000', 'updated_at');
create trigger limits before insert on public.paddy_purchases for each row execute function public.limit_day('3000', 'updated_at');
create trigger limits before insert on public.milling_runs for each row execute function public.limit_day('3000', 'updated_at');
create trigger limits before insert on public.sales for each row execute function public.limit_day('3000', 'updated_at');
create trigger limits before insert on public.stock_adjustments for each row execute function public.limit_day('500', 'created_at');
create trigger limits before insert on public.farmers for each row execute function public.limit_day('3000', 'created_at');
create trigger limits before insert on public.buyers for each row execute function public.limit_day('3000', 'created_at');

-- ---------------------------------------------------------------- for the whole company, or for one mill

-- The companies where this person holds one of these roles for ALL mills. Someone of one mill is not in this list.
create function public.my_whole_org_ids(p_roles public.role_t[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.org_id from public.memberships m
  where m.email = public.my_email() and m.mill_id is null and m.role = any (p_roles)
$$;
-- The company of a mill, but only of a mill this person may see.
create function public.org_of_my_mill(p_mill uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select mi.org_id from public.mills mi where mi.id = p_mill and mi.id in (select public.my_mill_ids(enum_range(null::public.role_t)))
$$;
grant execute on function public.my_whole_org_ids(public.role_t[]), public.org_of_my_mill(uuid) to app_user;

-- ---------------------------------------------------------------- the company's tax and permits

-- The tax is about all mills together. An accountant of one mill could change it, and a manager of one mill saw half of it.
drop policy tax_read on public.tax_settings;
drop policy tax_edit on public.tax_settings;
create policy tax_read on public.tax_settings for select to app_user
  using (org_id in (select public.my_whole_org_ids('{owner,manager,accountant,viewer}')));
create policy tax_edit on public.tax_settings for update to app_user
  using (org_id in (select public.my_whole_org_ids('{owner,accountant}'))) with check (org_id in (select public.my_whole_org_ids('{owner,accountant}')));

-- A permit of the whole company is added, renewed and taken off by someone who works for the whole company.
drop policy permits_add on public.permits;
drop policy permits_edit on public.permits;
create policy permits_add on public.permits for insert to app_user
  with check (case when mill_id is null then org_id in (select public.my_whole_org_ids('{owner,manager}')) else mill_id in (select public.my_mill_ids('{owner,manager}')) end);
create policy permits_edit on public.permits for update to app_user
  using (case when mill_id is null then org_id in (select public.my_whole_org_ids('{owner,manager}')) else mill_id in (select public.my_mill_ids('{owner,manager}')) end)
  with check (case when mill_id is null then org_id in (select public.my_whole_org_ids('{owner,manager}')) else mill_id in (select public.my_mill_ids('{owner,manager}')) end);

-- The photo of a report belongs to its writer. The rule looked up the mill, which the gate clerk and the operator now read elsewhere (below).
drop policy file_add on public.files;
drop policy file_edit on public.files;
create policy file_add on public.files for insert to app_user
  with check ((permit_id in (select p.id from public.permits p where p.deleted_at is null and p.org_id = files.org_id
      and case when p.mill_id is null then p.org_id in (select public.my_whole_org_ids('{owner,manager}')) else p.mill_id in (select public.my_mill_ids('{owner,manager}')) end))
    or (notice_id in (select n.id from public.notices n where n.deleted_at is null and n.created_by = auth.uid() and public.org_of_my_mill(n.mill_id) = files.org_id)));
create policy file_edit on public.files for update to app_user
  using (permit_id in (select p.id from public.permits p
    where case when p.mill_id is null then p.org_id in (select public.my_whole_org_ids('{owner,manager}')) else p.mill_id in (select public.my_mill_ids('{owner,manager}')) end))
  with check (true);

-- ---------------------------------------------------------------- staff names

-- The names of the people who work at the same mills. Someone of one mill saw the email of everyone in the company.
create or replace view public.org_people with (security_barrier) as
select distinct u.id as user_id, m.org_id, lower(u.email) as email
from public.memberships m
join auth.users u on lower(u.email) = m.email
where m.org_id in (select public.my_whole_org_ids('{owner,manager,accountant}'))
  or m.mill_id in (select public.my_mill_ids('{manager,accountant}'))
  or m.mill_id is null and m.org_id in (select public.my_org_ids('{manager,accountant}'));

-- ---------------------------------------------------------------- what the gate and the machines need to know

-- The gate clerk and the operator don't see money, but the row of a mill told them what milling costs, what by-products bring in,
-- and above which amount the owner has to say yes. They now get the mill through this list, without those three.
create view public.my_mills with (security_barrier) as
select id, org_id, name, capacity_t_day, case when money then milling_cost_per_kg end as milling_cost_per_kg, case when money then byproduct_per_kg end as byproduct_per_kg,
  hpp_per_kg, het_per_kg, lat, lon, need_photo, case when money then approve_over_rp end as approve_over_rp, created_at, created_by, deleted_at
from (select mi.*, mi.id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')) as money
      from public.mills mi where mi.id in (select public.my_mill_ids(enum_range(null::public.role_t)))) seen;
drop policy mill_read on public.mills;
create policy mill_read on public.mills for select to app_user -- by company first: a mill that is being added is not in the list of mills yet
  using (org_id in (select public.my_whole_org_ids('{owner,manager,accountant,viewer}')) or id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')));

-- The operator picks a farmer by name when paddy is milled. Phone numbers and villages are personal data (UU PDP), and not needed for that.
create view public.my_farmers with (security_barrier) as
select id, mill_id, name, case when details then village end as village, case when details then phone end as phone, created_at, created_by, deleted_at
from (select f.*, f.mill_id in (select public.my_mill_ids('{owner,manager,clerk,accountant,viewer}')) as details
      from public.farmers f where f.mill_id in (select public.my_mill_ids(enum_range(null::public.role_t)))) seen;
drop policy farmer_read on public.farmers;
create policy farmer_read on public.farmers for select to app_user
  using (mill_id in (select public.my_mill_ids('{owner,manager,clerk,accountant,viewer}'))
    or created_by = auth.uid() and mill_id in (select public.my_mill_ids('{operator}'))); -- a name they just added themselves
-- The operator sees what has to be milled for whom, and no longer at what price.
create view public.my_orders with (security_barrier) as
select o.id, o.mill_id, o.buyer_id, o.item, o.kg, case when o.mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')) then o.price_per_kg end as price_per_kg,
  o.due_on, o.note, o.closed_at, o.created_at, o.created_by, o.deleted_at, o.updated_at
from public.orders o where o.mill_id in (select public.my_mill_ids('{owner,manager,operator,accountant,viewer}'));
drop policy ord_read on public.orders;
create policy ord_read on public.orders for select to app_user using (mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}')));
grant select on public.my_mills, public.my_farmers, public.my_orders to app_user;

-- ---------------------------------------------------------------- a payment stays a payment

-- Managers and accountants could turn "paid" back into "not paid", and with it take cash out of what should be in the box.
-- The app never offered that. Only the owner can.
create function public.guard_unpay() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.from_app() and old.paid and not new.paid and not public.has_mill_role(old.mill_id, '{owner}') then
    raise exception 'Hanya pemilik yang bisa membatalkan pembayaran.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_unpay before update on public.paddy_purchases for each row execute function public.guard_unpay();
create trigger guard_unpay before update on public.sales for each row execute function public.guard_unpay();

-- ---------------------------------------------------------------- photos of the scale

-- There was no limit, so one stolen staff login could fill the database. A busy mill sends some tens a day.
create index scale_photos_created on public.scale_photos (created_at);
create function public.limit_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_mill uuid := public.scale_mill(new.path);
begin
  perform pg_advisory_xact_lock(hashtext('scale_photos:' || v_mill));
  if (select count(*) from public.scale_photos where created_at > now() - interval '24 hours' and path like v_mill::text || '/%') >= 500 then
    raise exception 'Terlalu banyak foto dalam 24 jam. Coba lagi besok.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limits before insert on public.scale_photos for each row execute function public.limit_photos();
