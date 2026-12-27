-- File 4: who may see and change what. Postgres checks these rules on every row, so a mistake in the
-- app cannot show one company's data to another.

-- ---------------------------------------------------------------- who am I, and where do I work

-- The email of the person asking, only when it is confirmed and not banned. Every rule goes through this.
create function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid() and u.email_verified and not u.banned
$$;

-- Does this person hold one of these roles in the company (at any mill)?
create function public.has_org_role(p_org uuid, p_roles public.role_t[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.email = public.my_email() and m.role = any (p_roles)
  )
$$;

create function public.is_org_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_org_role(p_org, array['owner']::public.role_t[])
$$;

-- Does this person hold one of these roles for this mill?
create function public.has_mill_role(p_mill uuid, p_roles public.role_t[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mills mi
    join public.memberships m on m.org_id = mi.org_id
    where mi.id = p_mill and m.email = public.my_email()
      and (m.mill_id is null or m.mill_id = p_mill)
      and m.role = any (p_roles)
  )
$$;

-- Can this person see this mill? (Reads only memberships, so it also works for a mill that is being added right now.)
create function public.can_see_mill(p_org uuid, p_mill uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.email = public.my_email()
      and (m.mill_id is null or m.mill_id = p_mill)
  )
$$;

-- All companies, or all mills, where this person holds one of these roles. The row rules below use
-- these, because Postgres works the list out once per request instead of once per row.
create function public.my_org_ids(p_roles public.role_t[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.org_id from public.memberships m
  where m.email = public.my_email() and m.role = any (p_roles)
$$;

create function public.my_mill_ids(p_roles public.role_t[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct mi.id from public.mills mi
  join public.memberships m on m.org_id = mi.org_id
  where m.email = public.my_email()
    and (m.mill_id is null or m.mill_id = mi.id)
    and m.role = any (p_roles)
$$;

grant execute on function public.my_email(), public.has_org_role(uuid, public.role_t[]), public.has_mill_role(uuid, public.role_t[]),
  public.can_see_mill(uuid, uuid), public.is_org_owner(uuid), public.my_org_ids(public.role_t[]), public.my_mill_ids(public.role_t[]) to app_user;

-- ---------------------------------------------------------------- what the app may do at all

-- Nothing is ever deleted for good through the app, except that an owner can take someone off the team.
-- Companies and their tax settings are only made by create_org() (file 6).
-- audit_log and app_settings are not listed: the app cannot touch them.
grant select, insert, update on public.mills, public.memberships, public.farmers, public.buyers, public.machines, public.permits,
  public.gate_visits, public.paddy_purchases, public.milling_runs, public.orders, public.sales, public.stock_adjustments,
  public.expenses, public.advances, public.cash_counts to app_user;
grant select, update on public.organizations, public.tax_settings to app_user;
grant delete on public.memberships to app_user;

-- ---------------------------------------------------------------- the row rules

-- Every table is closed until a rule below opens some of its rows.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- One line per table: who reads, who adds, who changes. By mill or by company.
do $$
declare
  r record;
  rule text;
begin
  for r in select v.*, case v.per when 'mill' then 'mill_id in (select public.my_mill_ids(%s))' else 'org_id in (select public.my_org_ids(%s))' end as cond
    from (values
    -- table               name      per        read                                      add                                 change (pay, close, hide)
    ('gate_visits',       'gate',   'mill',    '{owner,manager,clerk,accountant,viewer}',    '{owner,manager,clerk}',            '{owner,manager,clerk}'),
    ('paddy_purchases',   'buy',    'mill',    '{owner,manager,clerk,accountant,viewer}',    '{owner,manager,clerk}',            '{owner,manager}'),
    ('milling_runs',      'run',    'mill',    '{owner,manager,operator,accountant,viewer}', '{owner,manager,operator}',         '{owner,manager}'),
    ('sales',             'sale',   'mill',    '{owner,manager,accountant,viewer}',          '{owner,manager}',                  '{owner,manager,accountant}'),
    ('orders',            'ord',    'mill',    '{owner,manager,operator,accountant,viewer}', '{owner,manager}',                  '{owner,manager}'),
    ('stock_adjustments', 'adj',    'mill',    '{owner,manager,operator,accountant,viewer}', '{owner,manager}',                  '{owner,manager}'),
    ('machines',          'mach',   'mill',    'everyone',                                   '{owner,manager}',                  '{owner,manager,operator}'),
    ('expenses',          'exp',    'mill',    '{owner,manager,accountant,viewer}',          '{owner,manager,accountant}',       '{owner,manager}'),
    ('cash_counts',       'cash',   'mill',    '{owner,manager,accountant}',                 '{owner,manager,accountant}',       '{owner}'),
    ('farmers',           'farmer', 'company', 'everyone',                                   '{owner,manager,clerk,operator}',   '{owner,manager}'),
    ('buyers',            'buyer',  'company', '{owner,manager,accountant,viewer}',          '{owner,manager}',                  '{owner,manager}'),
    ('advances',          'adv',    'company', '{owner,manager,clerk,accountant,viewer}',    null /* see below */,               '{owner,manager}'),
    ('tax_settings',      'tax',    'company', '{owner,manager,accountant,viewer}',          null /* made with the company */,   '{owner,accountant}')
  ) as v(tbl, name, per, can_read, can_add, can_change)
  loop
    rule := format('create policy %I on public.%I for select to app_user using (%s)', r.name || '_read', r.tbl, r.cond);
    execute format(rule, case r.can_read when 'everyone' then 'enum_range(null::public.role_t)' else quote_literal(r.can_read) end);
    if r.can_add is not null then
      rule := format('create policy %I on public.%I for insert to app_user with check (%s)', r.name || '_add', r.tbl, r.cond);
      execute format(rule, quote_literal(r.can_add));
    end if;
    rule := format('create policy %I on public.%I for update to app_user using (%s) with check (%s)', r.name || '_edit', r.tbl, r.cond, r.cond);
    execute format(rule, quote_literal(r.can_change), quote_literal(r.can_change));
  end loop;
end $$;

-- An advance given at a mill: only by someone who works at that mill.
create policy adv_add on public.advances for insert to app_user
  with check (org_id in (select public.my_org_ids('{owner,manager}'))
    and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager}'))));

-- Companies: everyone in it reads, the owner renames it.
create policy org_read on public.organizations for select to app_user
  using (id in (select public.my_org_ids(enum_range(null::public.role_t))));
create policy org_edit on public.organizations for update to app_user
  using (public.is_org_owner(id)) with check (public.is_org_owner(id));

-- Mills: the people of that mill read, the owner adds and changes.
create policy mill_read on public.mills for select to app_user using (public.can_see_mill(org_id, id));
create policy mill_add on public.mills for insert to app_user with check (public.is_org_owner(org_id));
create policy mill_edit on public.mills for update to app_user
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

-- Team: you see your own row, the owner sees and manages everyone. An owner cannot remove themselves.
-- Nobody changes a row: remove the person and add them again.
create policy member_read on public.memberships for select to app_user
  using (email = public.my_email() or public.is_org_owner(org_id));
create policy member_add on public.memberships for insert to app_user
  with check (public.is_org_owner(org_id)
    and (mill_id is null or exists (select 1 from public.mills mi where mi.id = mill_id and mi.org_id = memberships.org_id)));
create policy member_remove on public.memberships for delete to app_user
  using (public.is_org_owner(org_id) and email <> public.my_email());

-- Permits: a permit of one mill only for those who may see that mill, one of the whole company for
-- everyone of the company with the right role.
create policy permits_read on public.permits for select to app_user
  using (org_id in (select public.my_org_ids('{owner,manager,accountant,viewer}'))
    and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager,accountant,viewer}'))));
create policy permits_add on public.permits for insert to app_user
  with check (org_id in (select public.my_org_ids('{owner,manager}'))
    and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager}'))));
create policy permits_edit on public.permits for update to app_user
  using (org_id in (select public.my_org_ids('{owner,manager}'))
    and (mill_id is null or mill_id in (select public.my_mill_ids('{owner,manager}'))))
  with check (org_id in (select public.my_org_ids('{owner,manager}')));
