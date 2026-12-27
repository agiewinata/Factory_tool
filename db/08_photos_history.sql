-- File 8: photos of the scale, and the history of every change.

-- ---------------------------------------------------------------- photos

-- "<mill id>/<purchase id>.jpg" -> the mill id, or nothing for any other name.
create function public.scale_mill(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    then split_part(p_name, '/', 1)::uuid end
$$;
grant execute on function public.scale_mill(text) to app_user;

-- Once sent, a photo cannot be swapped or removed: the app may only add and look. Who sent it and when
-- is filled in by the database, so those two columns cannot be sent.
grant select, insert (path, data) on public.scale_photos to app_user;
create policy scale_add on public.scale_photos for insert to app_user
  with check (public.scale_mill(path) in (select public.my_mill_ids('{owner,manager,clerk}')));
create policy scale_read on public.scale_photos for select to app_user
  using (public.scale_mill(path) in (select public.my_mill_ids('{owner,manager,clerk,accountant,viewer}')));

-- A purchase's photo must be its own, and already sent. A mill can require one.
create function public.check_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.photo is not null then
    if new.photo <> new.mill_id::text || '/' || new.id::text || '.jpg'
       or not exists (select 1 from public.scale_photos s where s.path = new.photo) then
      raise exception 'Foto timbangan belum terkirim.' using errcode = 'P0001', hint = 'no_photo';
    end if;
  elsif current_setting('role', true) = 'app_user'
        and exists (select 1 from public.mills m where m.id = new.mill_id and m.need_photo) then
    raise exception 'Pabrik ini wajib foto timbangan.' using errcode = 'P0001', hint = 'need_photo';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- history

-- Every change is written down. Nobody can change or read this table through the app; the owner reads
-- a safe part of it through the view "activity" (file 9).
create function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := coalesce(to_jsonb(new), to_jsonb(old));
  v_org uuid;
begin
  v_org := case
    when tg_table_name = 'organizations' then (r ->> 'id')::uuid
    when r ? 'org_id' then (r ->> 'org_id')::uuid
    when r ? 'mill_id' then (select m.org_id from public.mills m where m.id = (r ->> 'mill_id')::uuid)
  end;
  insert into public.audit_log (table_name, row_id, action, before, after, org_id)
  values (
    tg_table_name,
    coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'), (to_jsonb(new) ->> 'org_id'))::uuid,
    tg_op,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end,
    v_org
  );
  return coalesce(new, old);
end $$;
