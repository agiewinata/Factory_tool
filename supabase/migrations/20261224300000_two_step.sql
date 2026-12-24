-- Giling: 2-step login. Run after the first three files.
--
-- Someone who turned on 2-step login (a 6-digit code from an authenticator app) gets no data at all
-- with only a password, even by calling the database directly. Their login must also have passed the
-- code (Supabase calls this level "aal2"). People without 2-step login work as before.
--
-- If someone loses their phone: Supabase dashboard > Authentication > Users > the person > remove
-- their MFA factor. They can then sign in with the password and turn it on again.

create or replace function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
    )
$$;
revoke execute on function public.my_email() from public, anon;
grant execute on function public.my_email() to authenticated;
