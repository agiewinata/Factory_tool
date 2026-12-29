-- File 10: which check runs on which table, and when.
-- Checks at the same moment run in the order of their names: "gone_order" before "links",
-- "locked" before "money", and "z_touch" last.

do $$
declare
  r record;
  t text;
begin
  for r in select * from (values
    -- name           moment                                function              tables
    ('stamp',        'before insert',                       'stamp_created_by',   '{organizations,mills,memberships,farmers,buyers,machines,permits,gate_visits,paddy_purchases,milling_runs,orders,sales,stock_adjustments,expenses,advances,cash_counts}'),
    ('z_touch',      'before insert or update',             'touch_updated_at',   '{permits,gate_visits,paddy_purchases,milling_runs,orders,sales,expenses,advances,cash_counts}'),
    ('audit',        'after insert or update or delete',    'write_audit',        '{organizations,mills,memberships,farmers,buyers,machines,tax_settings,permits,gate_visits,paddy_purchases,milling_runs,orders,sales,stock_adjustments,expenses,advances,cash_counts}'),
    -- changing
    ('guard',        'before update',                       'guard_update',       '{organizations,mills,memberships,farmers,buyers,machines,tax_settings,permits,gate_visits,paddy_purchases,milling_runs,orders,sales,stock_adjustments,expenses,advances,cash_counts}'),
    ('locked',       'before update',                       'only_hide_or_pay',   '{permits,paddy_purchases,milling_runs,sales,stock_adjustments,expenses,advances,cash_counts}'),
    -- adding
    ('guard_new',    'before insert',                       'guard_insert',       '{gate_visits,paddy_purchases,milling_runs,orders,sales,stock_adjustments,expenses,advances}'),
    ('limits',       'before insert',                       'limit_rows',         '{mills,memberships,machines,permits,orders,expenses,advances,cash_counts}'),
    ('service_date', 'before insert or update',             'guard_service_date', '{machines}'),
    ('dates',        'before insert',                       'order_dates',        '{orders}'),
    ('links',        'before insert or update',             'check_links',        '{gate_visits,paddy_purchases,milling_runs,orders,sales,advances}'),
    ('links',        'before insert',                       'check_permit',       '{permits}'),
    ('gone_order',   'before insert',                       'drop_gone_order',    '{sales}'),
    ('photo',        'before insert',                       'check_photo',        '{paddy_purchases}'),
    -- money
    ('money',        'before insert or update',             'money_stamp',        '{paddy_purchases,sales,expenses,advances}'),
    ('cap_advance',  'before insert',                       'cap_advance',        '{paddy_purchases}'),
    ('repay',        'before insert',                       'check_repay',        '{advances}'),
    ('unadvance',    'before update',                       'check_unadvance',    '{advances}'),
    ('farmer_lock',  'before update',                       'lock_farmer',        '{advances}'),
    ('expected',     'before insert',                       'cash_expected',      '{cash_counts}')
  ) as v(name, moment, fn, tables)
  loop
    foreach t in array r.tables::text[] loop
      execute format('create trigger %I %s on public.%I for each row execute function public.%I()', r.name, r.moment, t, r.fn);
    end loop;
  end loop;
end $$;
