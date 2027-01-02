-- File 21: a quality sheet for every batch: what the staff measured of one milling result, with a number, and a photo in files.
-- Whether it "fits premium" or "fits medium" is worked out on screen (src/lib/model/quality.ts), from these numbers only.

create table public.quality_sheets (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  run_id uuid references public.milling_runs,    -- of the mill's own paddy,
  toll_run_id uuid references public.toll_runs,  -- or of somebody else's
  code text, -- the batch number, filled in by the database: Q260102-1
  water_pct numeric(4,1) not null check (water_pct between 5 and 30),
  broken_pct numeric(4,1) not null check (broken_pct between 0 and 100),
  menir_pct numeric(4,1) not null check (menir_pct between 0 and 100), -- pieces smaller than a fifth of a grain
  polish_pct numeric(4,1) check (polish_pct between 50 and 100),       -- the rest only when it was measured
  other_pct numeric(4,1) check (other_pct between 0 and 100),          -- yellow, chalky, red or damaged grains
  paddy_grains integer check (paddy_grains between 0 and 1000),        -- grains with the husk on, in 100 grams
  dirt_pct numeric(4,2) check (dirt_pct between 0 and 100),
  note text check (note is null or (length(note) <= 200 and note !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint sheet_of_one check (num_nonnulls(run_id, toll_run_id) = 1),
  check (broken_pct + menir_pct <= 100)
);
-- One sheet for a batch: a wrong one is hidden and measured again.
create unique index sheet_run on public.quality_sheets (run_id) where deleted_at is null;
create unique index sheet_toll_run on public.quality_sheets (toll_run_id) where deleted_at is null;

call public.protect('quality_sheets', '{owner,manager,operator,accountant,viewer}', '{owner,manager,operator}', '{owner,manager}', 1000);
create trigger code before insert on public.quality_sheets for each row execute function public.next_code('Q');

-- Which batch was sold. Empty: nobody chose one.
alter table public.sales add column sheet_id uuid references public.quality_sheets, add constraint sheet_of_rice check (sheet_id is null or item = 'rice');
create index sales_sheet on public.sales (sheet_id) where sheet_id is not null;

-- A photo of the sample on the sheet, kept like the photo of a report.
alter table public.files add column sheet_id uuid references public.quality_sheets on delete cascade;
alter table public.files drop constraint file_of_one, add constraint file_of_one check (num_nonnulls(permit_id, notice_id, sheet_id) = 1);
create index files_sheet on public.files (sheet_id) where sheet_id is not null;
create policy file_read_sheet on public.files for select to app_user using (sheet_id in (select id from public.quality_sheets));
create policy file_add_sheet on public.files for insert to app_user
  with check (sheet_id in (select s.id from public.quality_sheets s where s.deleted_at is null and s.mill_id in (select public.my_mill_ids('{owner,manager,operator}')) and public.org_of_my_mill(s.mill_id) = files.org_id));

-- The same as in file 16, for the three things a file can belong to.
create or replace function public.guard_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_of uuid := coalesce(new.permit_id, new.notice_id, new.sheet_id);
begin
  perform pg_advisory_xact_lock(hashtext('file:' || v_of));
  if (select count(*) from public.files where deleted_at is null and (permit_id = v_of or notice_id = v_of or sheet_id = v_of)) >= 5 then
    raise exception 'Paling banyak 5 dokumen untuk satu izin, laporan atau lembar mutu.' using errcode = 'P0001';
  end if;
  new.created_at := now(); new.deleted_at := null;
  return new;
end $$;
