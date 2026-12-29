-- File 13: every mill has its own farmers, buyers, advances (kasbon) and approval limit.
-- Before this they belonged to the company, and its mills shared them. Nothing is lost: a farmer who sold to two mills
-- is in the list of both from now on, each with the records of that mill and what they still owe there.

alter table public.farmers add column mill_id uuid references public.mills on delete cascade;
alter table public.buyers add column mill_id uuid references public.mills on delete cascade;
alter table public.mills add column approve_over_rp bigint constraint mill_approve_over -- above this the owner must say yes; empty = off
  check (approve_over_rp is null or approve_over_rp between 1 and 100000000000);

-- ---------------------------------------------------------------- moving what is there

-- The checks refuse to move a record to another person or mill, also for the database owner. They rest during the move.
do $$
declare t text;
begin
  foreach t in array array['mills', 'farmers', 'buyers', 'gate_visits', 'paddy_purchases', 'milling_runs', 'orders', 'sales', 'advances'] loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;
end $$;

update public.mills m set approve_over_rp = o.approve_over_rp from public.organizations o where o.id = m.org_id;

-- Everyone with records, once per mill. Where they have the most they stay who they are; at another mill they get a copy with a new id.
create temp table moves on commit drop as
select person, mill_id, nth, case when nth = 1 then person else gen_random_uuid() end as new_id
from (
  select person, mill_id, row_number() over (partition by person order by count(*) desc, mill_id) as nth
  from (
    select farmer_id as person, mill_id from public.gate_visits
    union all select farmer_id, mill_id from public.paddy_purchases
    union all select farmer_id, mill_id from public.milling_runs
    union all select farmer_id, mill_id from public.advances
    union all select buyer_id, mill_id from public.orders
    union all select buyer_id, mill_id from public.sales
  ) records
  where person is not null and mill_id is not null
  group by person, mill_id
) counted;

do $$
declare r record;
begin
  for r in select * from (values ('farmers', 'village'), ('buyers', 'kind')) as v(tbl, own) loop
    -- Someone without records goes to the company's first mill.
    execute format('update public.%1$I p set mill_id = coalesce((select mill_id from moves where person = p.id and nth = 1),
      (select id from public.mills m where m.org_id = p.org_id order by m.deleted_at is not null, m.created_at, m.id limit 1))', r.tbl);
    execute format('insert into public.%1$I (id, org_id, mill_id, name, phone, %2$I, created_at, created_by, deleted_at)
      select m.new_id, p.org_id, m.mill_id, p.name, p.phone, p.%2$I, p.created_at, p.created_by, p.deleted_at from public.%1$I p join moves m on m.person = p.id where m.nth > 1', r.tbl, r.own);
  end loop;
  for r in select * from (values ('gate_visits', 'farmer_id'), ('paddy_purchases', 'farmer_id'), ('milling_runs', 'farmer_id'), ('advances', 'farmer_id'), ('orders', 'buyer_id'), ('sales', 'buyer_id')) as v(tbl, col) loop
    execute format('update public.%1$I r set %2$I = m.new_id, updated_at = now() from moves m where m.person = r.%2$I and m.mill_id = r.mill_id and m.nth > 1', r.tbl, r.col);
  end loop;
end $$;
update public.advances a set mill_id = f.mill_id, updated_at = now() from public.farmers f where f.id = a.farmer_id and a.mill_id is null;

-- An advance given at one mill and paid back at another: the debt moves along, so what a farmer owes altogether stays the same.
-- It is written down as a transfer, because no cash changed hands.
do $$
declare
  short record;
  rich record;
  v_need bigint;
  v_part bigint;
begin
  for short in select person, new_id, mill_id, -public.advance_left(new_id) as need from moves where public.advance_left(new_id) < 0 loop
    v_need := short.need;
    for rich in select new_id, mill_id, public.advance_left(new_id) as has from moves where person = short.person and public.advance_left(new_id) > 0 loop
      v_part := least(v_need, rich.has);
      continue when v_part <= 0;
      insert into public.advances (org_id, mill_id, farmer_id, kind, amount_rp, how, note, approved_at)
        select f.org_id, f.mill_id, f.id, v.kind, v_part, 'transfer', 'Sisa kasbon dipindah antar pabrik', now()
        from public.farmers f join (values (rich.new_id, 'repay'), (short.new_id, 'give')) as v(farmer, kind) on v.farmer = f.id;
      v_need := v_need - v_part;
    end loop;
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['mills', 'farmers', 'buyers', 'gate_visits', 'paddy_purchases', 'milling_runs', 'orders', 'sales', 'advances'] loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- the row rules, now by mill

drop view public.advance_balance; -- made again below
do $$
declare
  r record;
  rule text := 'mill_id in (select public.my_mill_ids(%s))';
begin
  for r in select * from (values
    -- table      name      read                                                             add                                        change
    ('farmers',  'farmer', 'enum_range(null::public.role_t)',                               '''{owner,manager,clerk,operator}''',     '''{owner,manager}'''),
    ('buyers',   'buyer',  '''{owner,manager,accountant,viewer}''',                         '''{owner,manager}''',                    '''{owner,manager}'''),
    ('advances', 'adv',    '''{owner,manager,clerk,accountant,viewer}''',                   '''{owner,manager}''',                    '''{owner,manager}''')
  ) as v(tbl, name, can_read, can_add, can_change) loop
    execute format('drop policy %1$I on public.%4$I; drop policy %2$I on public.%4$I; drop policy %3$I on public.%4$I', r.name || '_read', r.name || '_add', r.name || '_edit', r.tbl);
    execute format('create policy %I on public.%I for select to app_user using (' || rule || ')', r.name || '_read', r.tbl, r.can_read);
    execute format('create policy %I on public.%I for insert to app_user with check (' || rule || ')', r.name || '_add', r.tbl, r.can_add);
    execute format('create policy %I on public.%I for update to app_user using (' || rule || ') with check (' || rule || ')', r.name || '_edit', r.tbl, r.can_change, r.can_change);
    execute format('alter table public.%I drop column org_id, alter column mill_id set not null', r.tbl); -- its indexes go too
    execute format('create index on public.%I (mill_id)', r.tbl);
  end loop;
end $$;
create index advances_mill_updated on public.advances (mill_id, updated_at);
alter table public.advances drop constraint advances_mill_id_fkey, add constraint advances_mill_id_fkey foreign key (mill_id) references public.mills on delete cascade;
alter table public.organizations drop column approve_over_rp;

-- What each farmer still owes. It shows to whoever may read the advances and purchases it is made of.
create view public.advance_balance with (security_invoker = on) as
with p as (
  select farmer_id, sum(advance_rp) as taken from public.paddy_purchases where advance_rp > 0 and deleted_at is null group by farmer_id
)
select a.farmer_id, a.mill_id,
  (sum(case when a.kind = 'give' then a.amount_rp else -a.amount_rp end) - coalesce(max(p.taken), 0))::bigint as left_rp,
  max(a.given_on) filter (where a.kind = 'give') as last_given_on
from public.advances a left join p on p.farmer_id = a.farmer_id
where a.deleted_at is null and (a.kind = 'repay' or a.approved_at is not null)
group by a.farmer_id, a.mill_id;

-- Sales per month in Jakarta time, this year and last, now for each mill. The tax is on all of them together.
drop view public.monthly_turnover;
create view public.monthly_turnover with (security_invoker = on) as
select mill_id, to_char(created_at at time zone 'Asia/Jakarta', 'YYYY-MM') as month,
       sum(total_rp)::bigint as total_rp, coalesce(sum(total_rp) filter (where item in ('bran', 'husk')), 0)::bigint as other_rp
from public.sales
where deleted_at is null and created_at >= (date_trunc('year', now() at time zone 'Asia/Jakarta') - interval '1 year') at time zone 'Asia/Jakarta'
group by mill_id, 2;
grant select on public.advance_balance, public.monthly_turnover to app_user;

-- ---------------------------------------------------------------- the checks, now by mill

-- The farmer, buyer and truck of a record must be of the same mill; an order also of the same buyer and item.
create or replace function public.check_links() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  r record;
  v_there boolean;
begin
  for r in select * from (values ('farmer_id', 'farmers', 'Petani'), ('buyer_id', 'buyers', 'Pembeli'), ('gate_visit_id', 'gate_visits', 'Truk')) as v(col, tbl, what) where j ->> col is not null loop
    execute format('select exists (select 1 from public.%I where id = $1 and mill_id = $2)', r.tbl) into v_there using (j ->> r.col)::uuid, new.mill_id;
    if not v_there then raise exception '% tidak ditemukan di pabrik ini.', r.what using errcode = 'P0001'; end if;
  end loop;
  if j ->> 'order_id' is not null
     and not exists (select 1 from public.orders o where o.id = (j ->> 'order_id')::uuid
       and o.mill_id = new.mill_id and o.buyer_id = (j ->> 'buyer_id')::uuid and o.item = (j ->> 'item')) then
    raise exception 'Pesanan tidak cocok dengan pembeli, barang atau pabrik ini.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- The same as in file 7, with the limit of the mill instead of the company's.
create or replace function public.money_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  app boolean := current_setting('role', true) = 'app_user';
  v_limit bigint;
  boss boolean;
begin
  select approve_over_rp, not app or public.is_org_owner(org_id) into v_limit, boss from public.mills where id = new.mill_id;

  -- when it was paid, set by the server only
  if tg_table_name in ('paddy_purchases', 'sales') then
    new.paid_at := case when not new.paid then null when tg_op = 'UPDATE' and old.paid then old.paid_at else now() end;
  end if;

  if tg_table_name = 'paddy_purchases' then
    if tg_op = 'INSERT' then
      new.pay_ok_at := null; new.pay_ok_by := null;
    elsif new.pay_ok_at is distinct from old.pay_ok_at then
      if old.pay_ok_at is not null or new.pay_ok_at is null or not boss or old.deleted_at is not null then
        raise exception 'Hanya pemilik yang bisa menyetujui pembayaran.' using errcode = '42501';
      end if;
      new.pay_ok_at := now(); new.pay_ok_by := auth.uid();
    end if;
    if new.paid and (tg_op = 'INSERT' or not old.paid) and not boss and new.pay_ok_at is null
       and round((new.gross_kg - new.deduction_kg) * new.price_per_kg)::bigint - coalesce(new.advance_rp, 0) > v_limit then
      raise exception 'Pembayaran di atas batas perlu persetujuan pemilik.' using errcode = '42501', hint = 'needs_ok';
    end if;
  elsif tg_table_name in ('advances', 'expenses') then
    if tg_op = 'INSERT' then
      -- above the limit it waits for the owner; money that comes back never does
      new.approved_at := case when boss or v_limit is null or new.amount_rp <= v_limit or to_jsonb(new) ->> 'kind' = 'repay' then now() end;
      new.approved_by := case when new.approved_at is not null then auth.uid() end;
    elsif new.approved_at is distinct from old.approved_at or new.approved_by is distinct from old.approved_by then
      if old.approved_at is not null or new.approved_at is null or not boss or old.deleted_at is not null then
        raise exception 'Hanya pemilik yang bisa menyetujui.' using errcode = '42501';
      end if;
      new.approved_at := now(); new.approved_by := auth.uid();
    end if;
  end if;
  return new;
end $$;

-- The same as in file 11, without the exception for an advance that lost its mill: every advance has one now.
create or replace function public.only_hide_or_pay() returns trigger
language plpgsql set search_path = '' as $$
declare
  skip text[] := array['deleted_at', 'paid', 'paid_how', 'updated_at', 'net_kg', 'total_rp', 'paid_at', 'pay_ok_at', 'pay_ok_by', 'approved_at', 'approved_by'];
begin
  if to_jsonb(old) - skip is distinct from to_jsonb(new) - skip then
    raise exception 'Catatan tidak bisa diubah. Hapus lalu catat ulang.' using errcode = 'P0001';
  end if;
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception 'Catatan sudah dihapus.' using errcode = 'P0001';
  end if;
  return new;
end $$;
