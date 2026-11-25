-- DB-12 (outcome O13): the application schema exists and client-facing roles cannot enter it.
begin;
select plan(7);

select has_schema('app', 'the private application schema exists');

select ok(
  not has_schema_privilege('anon', 'app', 'usage'),
  'anon cannot use the application schema'
);
select ok(
  not has_schema_privilege('anon', 'app', 'create'),
  'anon cannot create objects in the application schema'
);
select ok(
  not has_schema_privilege('authenticated', 'app', 'usage'),
  'authenticated cannot use the application schema'
);
select ok(
  not has_schema_privilege('authenticated', 'app', 'create'),
  'authenticated cannot create objects in the application schema'
);

select is_empty(
  $$ select 1
     from pg_namespace n, aclexplode(n.nspacl) acl
     where n.nspname = 'app' and acl.grantee = 0 $$,
  'nothing on the application schema is granted to PUBLIC'
);

select is_empty(
  $$ select 1
     from pg_db_role_setting s
     join pg_roles r on r.oid = s.setrole
     cross join lateral unnest(s.setconfig) as setting
     where r.rolname = 'authenticator'
       and setting ~ '^pgrst\.db_schemas=(.*,)?\s*app\s*(,.*)?$' $$,
  'the Data API role is not configured to expose the application schema'
);

select * from finish();
rollback;
