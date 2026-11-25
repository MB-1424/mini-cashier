-- What:   create the private schema `app` that will hold every application table and function.
-- Why:    DB-12 (outcome O13): clients cannot reach tables. `app` is not exposed through the
--         Data API, and the client-facing roles `anon` and `authenticated` hold nothing on it.
-- Risk:   none to data; the schema is new and empty.
-- Verify: `npm run db:test` (supabase/tests/database/app_schema_access.test.sql).

create schema app;

comment on schema app is
  'Application tables and functions. Private: reached only by the API server (DB-12).';

-- Explicit, so the intent survives any later change of the defaults.
revoke all on schema app from public;
revoke all on schema app from anon, authenticated;
