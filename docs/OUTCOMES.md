# Outcomes and the tests that prove them

Every guaranteed outcome O1–O15 (plan Part D) maps to at least one named automated test.
`npm run check:repo` verifies this file: a row marked `proven` must name a test that exists in
the named file (TST-2). A test name listed here does not change without updating this file.

Status values: `proven`, or `pending (Step N)` for an outcome whose code is built in a later step.
Add a row for each further test that proves the same outcome.

| Outcome | Proven by (test name) | File | Status |
|---|---|---|---|
| O1 | — | — | pending (Step 2) |
| O2 | — | — | pending (Step 2) |
| O3 | — | — | pending (Step 2) |
| O4 | — | — | pending (Step 2) |
| O5 | — | — | pending (Step 2) |
| O6 | — | — | pending (Step 2) |
| O7 | — | — | pending (Step 2) |
| O8 | — | — | pending (Step 2) |
| O9 | — | — | pending (Step 2) |
| O10 | — | — | pending (Step 2) |
| O11 | — | — | pending (Step 2) |
| O12 | — | — | pending (Step 2) |
| O13 | — | — | pending (Step 2) |
| O14 | — | — | pending (Step 3) |
| O15 | — | — | pending (Step 3) |

## Guardrails already in place (Step 1)

These tests do not yet prove an outcome on real tables, but they protect the outcome from the
first table onward:

| Serves | Test name | File |
|---|---|---|
| O2 | no application column uses a float, money, zoneless timestamp, char, varchar or serial type | `supabase/tests/database/catalog_rules.test.sql` |
| O13 | anon cannot use the application schema | `supabase/tests/database/app_schema_access.test.sql` |
| O13 | every application table has row level security enabled | `supabase/tests/database/catalog_rules.test.sql` |
| O13 | no application function can be executed by anon or authenticated | `supabase/tests/database/catalog_rules.test.sql` |
