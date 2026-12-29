-- File 16: documents of a permit (a scan or PDF) and the photo of a report.

-- What the file is. Whoever may see its permit or report may see the file.
create table public.files (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  permit_id uuid references public.permits on delete cascade,
  notice_id uuid references public.notices on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120 and name !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069/\\]'),
  type text not null check (type in ('application/pdf', 'image/jpeg', 'image/png')),
  size integer not null check (size between 1 and 4000000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint file_of_one check (num_nonnulls(permit_id, notice_id) = 1)
);
create index files_org_updated on public.files (org_id, updated_at);
create index files_permit on public.files (permit_id) where permit_id is not null;
create index files_notice on public.files (notice_id) where notice_id is not null;

-- The file itself, when there is no file storage. Apart from the row above, so that lists stay light.
create table public.file_data (
  id uuid primary key references public.files on delete cascade,
  data bytea not null check (octet_length(data) between 1 and 4000000)
);

alter table public.files enable row level security;
alter table public.file_data enable row level security;
grant select, insert, update on public.files to app_user;
grant select, insert on public.file_data to app_user;

-- The rules of permits and notices decide: these questions run as the person asking.
create policy file_read on public.files for select to app_user
  using (permit_id in (select id from public.permits) or notice_id in (select id from public.notices));
create policy file_add on public.files for insert to app_user
  with check ((permit_id in (select p.id from public.permits p where p.deleted_at is null and p.org_id = files.org_id
      and case when p.mill_id is null then p.org_id in (select public.my_org_ids('{owner,manager}')) else p.mill_id in (select public.my_mill_ids('{owner,manager}')) end))
    or (notice_id in (select n.id from public.notices n join public.mills m on m.id = n.mill_id
      where n.deleted_at is null and n.created_by = auth.uid() and m.org_id = files.org_id)));
-- Taking a document off a permit: the people who may add one. The photo of a report stays.
create policy file_edit on public.files for update to app_user
  using (permit_id in (select p.id from public.permits p
    where case when p.mill_id is null then p.org_id in (select public.my_org_ids('{owner,manager}')) else p.mill_id in (select public.my_mill_ids('{owner,manager}')) end))
  with check (true);
create policy file_data_read on public.file_data for select to app_user using (id in (select f.id from public.files f where f.deleted_at is null));
create policy file_data_add on public.file_data for insert to app_user with check (id in (select f.id from public.files f where f.created_by = auth.uid() and f.created_at = now())); -- in the same step as its row

-- The bytes must be what they say they are, so nobody can hide a web page or a program behind the name of a document.
create function public.check_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_type text := (select type from public.files where id = new.id);
begin
  if not (case v_type
      when 'application/pdf' then substr(new.data, 1, 5) = '%PDF-'::bytea
      when 'image/jpeg' then substr(new.data, 1, 3) = '\xffd8ff'::bytea
      when 'image/png' then substr(new.data, 1, 8) = '\x89504e470d0a1a0a'::bytea
      else false end) then
    raise exception 'Isi dokumen tidak cocok dengan jenisnya.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger what_it_is before insert on public.file_data for each row execute function public.check_file();

-- At most 5 for each permit or report, and never dated by the app.
create function public.guard_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('file:' || coalesce(new.permit_id, new.notice_id)));
  if (select count(*) from public.files where deleted_at is null and coalesce(permit_id, notice_id) = coalesce(new.permit_id, new.notice_id)) >= 5 then
    raise exception 'Paling banyak 5 dokumen untuk satu izin atau laporan.' using errcode = 'P0001';
  end if;
  new.created_at := now(); new.deleted_at := null;
  return new;
end $$;

create trigger stamp before insert on public.files for each row execute function public.stamp_created_by();
create trigger z_touch before insert or update on public.files for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.files for each row execute function public.write_audit();
create trigger guard before update on public.files for each row execute function public.guard_update();
create trigger locked before update on public.files for each row execute function public.only_hide_or_pay();
create trigger limits before insert on public.files for each row execute function public.limit_rows();
create trigger most before insert on public.files for each row execute function public.guard_file();
