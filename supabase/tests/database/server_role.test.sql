-- DB-12, DB-6, DB-4: the server role has least privilege, and every foreign key is indexed.
begin;
select plan(9);

select ok(exists (select 1 from pg_roles where rolname = 'app_server' and rolcanlogin),
  'the server role exists and can log in');
select is(
  (select (rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolinherit)::text
     from pg_roles where rolname = 'app_server'),
  '(f,f,f,f,f)', 'the server role is no superuser, creates nothing and cannot bypass row security');
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'app' and pg_get_userbyid(c.relowner) = 'app_server' $$,
  'the server role owns nothing, so it cannot switch off a trigger, a constraint or row security');
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'app' and c.relkind = 'r'
       and (has_table_privilege('app_server', c.oid, 'delete')
            or has_table_privilege('app_server', c.oid, 'truncate')) $$,
  'the server role can delete or truncate no table');
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'app'
       and c.relname in ('documents', 'document_lines', 'sale_lines', 'zatca_submissions',
                         'audit_log', 'idempotency_keys')
       and has_table_privilege('app_server', c.oid, 'update') $$,
  'the server role cannot update an issued or audit row (O5)');
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'app' and c.relkind = 'r'
       and not exists (select 1 from pg_policy p where p.polrelid = c.oid
                        and 'app_server'::regrole = any (p.polroles)) $$,
  'every table has a row security policy for the server role');
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'app' and p.prosecdef $$,
  'every function runs with the caller''s rights (DB-13: no security definer is needed)');

-- DB-4: a foreign key without an index makes every parent check scan the child table.
select is_empty(
  $$ select con.conname
     from pg_constraint con
     join pg_namespace n on n.oid = con.connamespace
     where n.nspname = 'app' and con.contype = 'f'
       and not exists (
         select 1 from pg_index i
          where i.indrelid = con.conrelid
            and (i.indkey::int2[])[0:array_length(con.conkey, 1) - 1] @> con.conkey
            and (i.indkey::int2[])[0:array_length(con.conkey, 1) - 1] <@ con.conkey) $$,
  'every foreign key is backed by an index on its columns (DB-4)');
select is_empty(
  $$ select con.conname from pg_constraint con join pg_namespace n on n.oid = con.connamespace
     where n.nspname = 'app' and con.contype = 'f' and con.confdeltype <> 'r' $$,
  'every foreign key restricts deletes (DB-4)');

select * from finish();
rollback;
