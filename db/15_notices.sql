-- File 15: what people at a mill write themselves.
--   alert   a warning (Peringatan): everyone who works at the mill sees it and may mark it done.
--   report  a report to the owner (Laporan): only its writer and the owners see it, so it can also be about a manager.

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  mill_id uuid not null references public.mills on delete cascade,
  kind text not null check (kind in ('alert', 'report')),
  topic text not null default 'other' check (topic in ('machine', 'stock', 'farmer', 'people', 'other')),
  body text not null check (length(trim(body)) between 1 and 1000 and body !~ '[\x01-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]'), -- line breaks are fine
  urgent boolean not null default false,
  due_on date check (due_on is null or due_on between date '2020-01-01' and date '2100-01-01'), -- when it has to be done
  author text not null default '', -- the short name of who wrote it: staff cannot look up each other's email
  reply text check (reply is null or (length(trim(reply)) between 1 and 1000 and reply !~ '[\x01-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]')),
  replied_at timestamptz,
  done_at timestamptz,
  done_by text, -- a short name too
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now()
);
create index notices_mill_updated on public.notices (mill_id, updated_at);

alter table public.notices enable row level security;
grant select, insert, update on public.notices to app_user;

-- Who reads one is also who may mark it done, answer it or take it back. The check below says who does which.
create policy notice_read on public.notices for select to app_user
  using (mill_id in (select public.my_mill_ids(enum_range(null::public.role_t)))
    and (kind = 'alert' or created_by = auth.uid() or mill_id in (select public.my_mill_ids('{owner}'))));
create policy notice_add on public.notices for insert to app_user
  with check (mill_id in (select public.my_mill_ids('{owner,manager,clerk,operator,accountant}')));
create policy notice_edit on public.notices for update to app_user
  using (mill_id in (select public.my_mill_ids('{owner,manager,clerk,operator,accountant}'))
    and (kind = 'alert' or created_by = auth.uid() or mill_id in (select public.my_mill_ids('{owner}'))))
  with check (true);

-- The words never change. An owner answers a report and closes it; a warning is closed by anyone at the mill;
-- the writer, and for warnings also a manager, may take it back. Names and times are filled in here, never by the app.
create function public.guard_notice() returns trigger
language plpgsql set search_path = '' as $$
declare
  me text := split_part(coalesce(public.my_email(), ''), '@', 1);
  answers text[] := array['reply', 'replied_at', 'done_at', 'done_by', 'deleted_at', 'updated_at'];
  boss boolean := public.has_mill_role(new.mill_id, '{owner}');
begin
  if not public.from_app() then return new; end if;
  if tg_op = 'INSERT' then
    new.author := me;
    new.reply := null; new.replied_at := null; new.done_at := null; new.done_by := null; new.deleted_at := null;
    return new;
  end if;
  if to_jsonb(old) - answers is distinct from to_jsonb(new) - answers or old.deleted_at is not null then
    raise exception 'Tulisan ini tidak bisa diubah. Hapus lalu tulis lagi.' using errcode = 'P0001';
  end if;
  if new.reply is distinct from old.reply and (old.kind <> 'report' or new.reply is null or not boss) then
    raise exception 'Hanya pemilik yang bisa membalas laporan.' using errcode = '42501';
  end if;
  if new.done_at is distinct from old.done_at and old.kind = 'report' and not boss then
    raise exception 'Hanya pemilik yang bisa menutup laporan.' using errcode = '42501';
  end if;
  if new.deleted_at is not null and old.created_by is distinct from auth.uid() and not boss
     and not (old.kind = 'alert' and public.has_mill_role(old.mill_id, '{manager}')) then
    raise exception 'Hanya penulisnya yang bisa menghapus ini.' using errcode = '42501';
  end if;
  new.replied_at := case when new.reply is distinct from old.reply then now() else old.replied_at end;
  new.done_by := case when new.done_at is null then null when old.done_at is null then me else old.done_by end;
  new.done_at := case when new.done_at is null then null else coalesce(old.done_at, now()) end;
  return new;
end $$;

create trigger stamp before insert on public.notices for each row execute function public.stamp_created_by();
create trigger z_touch before insert or update on public.notices for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.notices for each row execute function public.write_audit();
create trigger guard before update on public.notices for each row execute function public.guard_update();
create trigger guard_new before insert on public.notices for each row execute function public.guard_insert();
create trigger limits before insert on public.notices for each row execute function public.limit_rows();
create trigger notice before insert or update on public.notices for each row execute function public.guard_notice();
