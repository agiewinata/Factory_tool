-- File 1: who can log in.
-- `npm run db:setup` runs these files in order, each one once. Never edit a file that was already
-- run on a real database: add a new one instead (11_..., 12_...).

-- The app opens the database as its owner, but turns itself into "app_user" for every request.
-- app_user only gets what these files hand out, and the row rules in file 4 decide per person.
do $$
begin
  if not exists (select from pg_roles where rolname = 'app_user') then create role app_user nologin; end if;
  execute format('grant app_user to %I', current_user); -- lets the owner turn into app_user
end $$;

-- By default Postgres lets everyone run every function. Not here: each one is handed out by name.
alter default privileges revoke execute on functions from public;
grant usage on schema public to app_user;

-- ---------------------------------------------------------------- login tables

-- Only the login part of the app (Better Auth) uses these, as the owner. app_user cannot read them.
create schema auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  two_factor_enabled boolean not null default false,
  banned boolean not null default false, -- true: loses access at once
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on auth.sessions (user_id);

create table auth.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  account_id text not null,
  provider_id text not null,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text, -- scrambled (hashed), never the password itself
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on auth.accounts (user_id);

create table auth.verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on auth.verifications (identifier);

create table auth.two_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  secret text not null,
  backup_codes text not null,
  verified boolean not null default false,
  failed_verification_count integer not null default 0,
  locked_until timestamptz
);
create index on auth.two_factors (user_id);

create table auth.rate_limits (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  count integer not null,
  last_request bigint not null
);

-- ---------------------------------------------------------------- who is asking

-- The person behind this request. The app sets app.user_id at the start of every request, for that
-- request only. Not set means nobody, and nobody gets nothing.
create function auth.uid() returns uuid
language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

grant usage on schema auth to app_user; -- to run auth.uid(); the tables above stay closed
grant execute on function auth.uid() to app_user;
