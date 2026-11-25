-- Catalogue scans over the `app` schema. Each scan must return nothing for the real schema, and
-- each is proven to catch a violation by building a deliberately wrong object inside this
-- transaction (rolled back at the end).
--   MON-1 / DB-2  no float, money, timestamp-without-zone, char(n), varchar or serial column
--   DB-12         row level security on every table; nothing granted to client roles;
--                 no function executable by client roles
--   DB-13         a security definer function pins an empty search_path
--   DB-4          no foreign key cascades, sets null or sets default
begin;
select plan(12);

create function pg_temp.forbidden_columns() returns setof text language sql stable as $$
  select format('%s.%s (%s)', c.table_name, c.column_name, c.data_type)
  from information_schema.columns c
  where c.table_schema = 'app'
    and (
      c.data_type in (
        'real', 'double precision', 'money', 'timestamp without time zone',
        'character', 'character varying'
      )
      or c.column_default like 'nextval(%'
    )
$$;

create function pg_temp.tables_without_rls() returns setof text language sql stable as $$
  select c.relname::text
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'app' and c.relkind in ('r', 'p') and not c.relrowsecurity
$$;

create function pg_temp.tables_open_to_clients() returns setof text language sql stable as $$
  select c.relname::text
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'app'
    and c.relkind in ('r', 'p', 'v', 'm')
    and (
      has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
      or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate, references, trigger')
    )
$$;

create function pg_temp.functions_open_to_clients() returns setof text language sql stable as $$
  select p.oid::regprocedure::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app'
    and (
      has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute')
    )
$$;

create function pg_temp.definers_with_loose_search_path() returns setof text language sql stable as $$
  select p.oid::regprocedure::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app'
    and p.prosecdef
    and not coalesce(p.proconfig, '{}'::text[]) @> array['search_path=""']
$$;

create function pg_temp.foreign_keys_with_side_effects() returns setof text language sql stable as $$
  select con.conname::text
  from pg_constraint con
  join pg_namespace n on n.oid = con.connamespace
  where n.nspname = 'app'
    and con.contype = 'f'
    and (con.confdeltype in ('c', 'n', 'd') or con.confupdtype in ('c', 'n', 'd'))
$$;

-- The real schema is clean.
select is_empty(
  'select * from pg_temp.forbidden_columns()',
  'no application column uses a float, money, zoneless timestamp, char, varchar or serial type'
);
select is_empty(
  'select * from pg_temp.tables_without_rls()',
  'every application table has row level security enabled'
);
select is_empty(
  'select * from pg_temp.tables_open_to_clients()',
  'no application table grants anything to anon or authenticated'
);
select is_empty(
  'select * from pg_temp.functions_open_to_clients()',
  'no application function can be executed by anon or authenticated'
);
select is_empty(
  'select * from pg_temp.definers_with_loose_search_path()',
  'every security definer function pins an empty search_path'
);
select is_empty(
  'select * from pg_temp.foreign_keys_with_side_effects()',
  'no application foreign key cascades, sets null or sets default'
);

-- The scans catch what they claim to catch.
create table app.probe_parent (id bigint generated always as identity primary key);
alter table app.probe_parent enable row level security;

create table app.probe_bad (
  id serial primary key,
  amount real,
  price double precision,
  cost money,
  happened_at timestamp,
  code char(3),
  name varchar(10),
  parent_id bigint references app.probe_parent on delete cascade
);
grant select on app.probe_bad to anon;

create function app.probe_open() returns integer language sql as 'select 1';

create function app.probe_loose_definer() returns integer
  language sql security definer as 'select 1';
revoke execute on function app.probe_loose_definer() from public;

create function app.probe_safe_definer() returns integer
  language sql security definer set search_path = '' as 'select 1';
revoke execute on function app.probe_safe_definer() from public;

select set_eq(
  'select * from pg_temp.forbidden_columns()',
  array[
    'probe_bad.id (integer)',
    'probe_bad.amount (real)',
    'probe_bad.price (double precision)',
    'probe_bad.cost (money)',
    'probe_bad.happened_at (timestamp without time zone)',
    'probe_bad.code (character)',
    'probe_bad.name (character varying)'
  ],
  'the column scan reports each forbidden type and a serial key'
);
select set_eq(
  'select * from pg_temp.tables_without_rls()',
  array['probe_bad'],
  'the row level security scan reports a table without it'
);
select set_eq(
  'select * from pg_temp.tables_open_to_clients()',
  array['probe_bad'],
  'the privilege scan reports a table granted to anon'
);
select set_eq(
  'select * from pg_temp.functions_open_to_clients()',
  array['app.probe_open()'],
  'the function scan reports a function left executable by PUBLIC'
);
select set_eq(
  'select * from pg_temp.definers_with_loose_search_path()',
  array['app.probe_loose_definer()'],
  'the definer scan reports only the function without a pinned search_path'
);
select set_eq(
  'select * from pg_temp.foreign_keys_with_side_effects()',
  array['probe_bad_parent_id_fkey'],
  'the foreign key scan reports a cascading delete'
);

select * from finish();
rollback;
