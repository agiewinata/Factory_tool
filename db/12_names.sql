-- File 12: people on the team have a name, so a record says "Rini" and not half of an email address.

alter table public.memberships add column name text
  constraint memberships_name check (name is null or (length(trim(name)) between 1 and 60 and name !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]'));

-- The owner may change the name on a job, and nothing else on it: the role, the email and the mill stay as they are.
revoke update on public.memberships from app_user;
grant update (name) on public.memberships to app_user;
create policy member_rename on public.memberships for update to app_user
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

-- Staff names, for the people who see reports about them. The same rows as before, with the name added.
create or replace view public.org_people with (security_barrier) as
select distinct on (m.org_id, u.id) u.id as user_id, m.org_id, lower(u.email) as email, m.name
from public.memberships m
join auth.users u on lower(u.email) = m.email
where m.org_id in (select public.my_org_ids('{owner,manager,accountant}'))
order by m.org_id, u.id, m.name nulls last;
