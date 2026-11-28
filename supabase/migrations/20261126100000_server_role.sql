-- What:   the role `app_server`, the only role the API server connects as.
-- Why:    DB-12 (outcome O13): the API is the only door, and it works with the least
--         privilege: it can use the `app` schema and exactly the tables and functions that
--         later migrations grant to it. It owns nothing, so it cannot switch off a trigger,
--         a constraint or row level security.
-- Risk:   none to data. The role has no password here (a secret is never in a migration,
--         CLAUDE.md section 2 item 8); until one is set outside the repository, nobody can
--         log in as this role.
-- Verify: `npm run db:test` (server_role.test.sql).

create role app_server login noinherit nocreatedb nocreaterole;

comment on role app_server is
  'The API server. Least privilege on schema app; its password is set outside the repository.';

grant usage on schema app to app_server;

-- The money formulas are needed by the checks on the tables the server writes to.
grant execute on function app.divide_half_up(bigint, bigint) to app_server;
grant execute on function app.net_of_gross(bigint, integer) to app_server;
grant execute on function app.vat_of_net(bigint, integer) to app_server;
grant execute on function app.max_rounding_for(bigint, integer) to app_server;
grant execute on function app.allocated_slice(bigint, bigint, bigint, bigint) to app_server;
