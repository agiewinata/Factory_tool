-- File 24: old records from one Excel file: farmers, buyers, what is still owed, and the stock on the first day.
-- The app reads the file and sends the rows; here they get a name, so the whole file can be taken back in one step.

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120 and name !~ '[\x01-\x1f\x7f\u202a-\u202e\u2066-\u2069]'), -- of the file
  counts jsonb not null default '{}' check (length(counts::text) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz, -- taken back
  updated_at timestamptz not null default now()
);
call public.protect('imports', '{owner}', '{owner}', '{owner}', 20);

do $$
declare t text;
begin
  foreach t in array array['farmers', 'buyers', 'advances', 'debts', 'stock_adjustments'] loop
    execute format('alter table public.%I add column import_id uuid references public.imports', t);
    execute format('create index on public.%I (import_id) where import_id is not null', t);
  end loop;
end $$;

-- Only what is saved together with an import belongs to it.
create function public.check_import() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.import_id is distinct from old.import_id then raise exception 'Bagian ini tidak bisa diubah (import_id).' using errcode = 'P0001'; end if;
  elsif new.import_id is not null and not exists (select 1 from public.imports i where i.id = new.import_id and i.mill_id = new.mill_id and i.created_by = auth.uid() and i.updated_at = now()) then
    raise exception 'Impor tidak ditemukan.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Taking an import back hides its rows, except what was used since: a farmer with a delivery, a bill that was paid, an advance that was partly paid back.
create function public.undo_import() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.stock_adjustments set deleted_at = now() where import_id = new.id and deleted_at is null;
  update public.debts set deleted_at = now() where import_id = new.id and deleted_at is null and not paid;
  update public.advances a set deleted_at = now() where import_id = new.id and deleted_at is null and public.advance_left(a.farmer_id) >= a.amount_rp;
  update public.farmers f set deleted_at = now() where import_id = new.id and deleted_at is null
    and not exists (select 1 from public.gate_visits where farmer_id = f.id) and not exists (select 1 from public.paddy_purchases where farmer_id = f.id)
    and not exists (select 1 from public.milling_runs where farmer_id = f.id) and not exists (select 1 from public.plantings where farmer_id = f.id)
    and not exists (select 1 from public.advances where farmer_id = f.id and deleted_at is null) and not exists (select 1 from public.debts where farmer_id = f.id and deleted_at is null);
  update public.buyers b set deleted_at = now() where import_id = new.id and deleted_at is null
    and not exists (select 1 from public.orders where buyer_id = b.id) and not exists (select 1 from public.sales where buyer_id = b.id)
    and not exists (select 1 from public.debts where buyer_id = b.id and deleted_at is null);
  return null;
end $$;
create trigger undo after update of deleted_at on public.imports for each row when (new.deleted_at is not null and old.deleted_at is null) execute function public.undo_import();
do $$
declare t text;
begin
  foreach t in array array['farmers', 'buyers', 'advances', 'debts', 'stock_adjustments'] loop
    execute format('create trigger imported before insert or update on public.%I for each row execute function public.check_import()', t);
  end loop;
end $$;
