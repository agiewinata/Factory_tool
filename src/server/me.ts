// Who is signed in, their companies, and what they may do there (GET /api/me).
import { readJson } from './db';
import type { Person } from './http';

const QUESTION = `
with mine as (select org_id, mill_id, role, email, created_at from public.memberships where email = public.my_email())
select json_build_object(
  'user', json_build_object('id', $1::uuid, 'email', $2::text),
  'orgs', (select coalesce(json_agg(json_build_object('id', o.id, 'name', o.name, 'approve_over_rp', o.approve_over_rp) order by o.created_at), '[]')
           from public.organizations o where o.id in (select org_id from mine)),
  'mine', (select coalesce(json_agg(json_build_object('org_id', org_id, 'mill_id', mill_id, 'role', role, 'email', email) order by created_at), '[]') from mine)
)::text as json`;

export const me = (person: Person): Promise<string> => readJson(person.id, QUESTION, [person.id, person.email]);
