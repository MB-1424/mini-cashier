-- What:   lets the `postgres` role act as `app_server` with SET ROLE (no inherited rights).
-- Why:    the database tests and support checks must run the write functions with exactly
--         the server's privileges, to prove that the server can do its work and nothing more
--         (DB-12, outcome O13). `postgres` already has every right `app_server` has.
-- Risk:   none; no role gains a privilege it did not already hold.
-- Verify: `npm run db:test` (every write test runs under `set local role app_server`).

grant app_server to postgres with inherit false, set true;
