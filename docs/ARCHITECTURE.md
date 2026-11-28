# Architecture

Summary of how the system fits together. The plan (`docs/CASHIER_PLAN_V1.md`, Part E) holds the
reasoning; `docs/DECISIONS.md` holds every departure from it.

## Parts

| Part | Folder | State after Step 1 |
|---|---|---|
| API and owner panel (Next.js) | `apps/web` | `/api/v1` for the handheld (enrol, sign-in, items, sales, confirm, cancel), one route wrapper, error catalogue, staging test bench; the panel is Step 4 |
| Cashier app (Kotlin) | `apps/android` | rules and Step 1 decisions; the proven toolchain and receipt printing live in `spikes/4-hello-receipt` |
| ZATCA signer (PHP) | `services/zatca-signer` | skeleton: front controller and health handler; library chosen (D-12) |
| Money and VAT arithmetic | `packages/money` | the VAT rule D-13 and refunds, 100% coverage, mutation score 100 |
| API contract | `packages/contracts` | Zod schemas, `openapi.json` generated from them (D-18) |
| Database (Supabase Postgres) | `supabase` | schema `app`: tables, constraints, immutability, commit-time checks, one function per operation, role `app_server` (D-19) |
| Approved sample documents | `tests/golden` | first files arrive with the spikes and Step 2 |
| Repository checks | `tools` | `guard` and the small checks named in the standards |

## Rules that shape everything

- The API is the only door. Devices and the panel never reach tables; application tables and
  functions live in the schema `app`, which the Data API does not expose (DB-12).
- Money is integer halalas and is computed on the server only (MON-1, MON-12).
- One business operation is one Postgres function in one transaction (DB-9).
- The signer is stateless and is the only holder of the ZATCA key and certificate (plan E5).

## Request path (from Step 2 on)

Device or panel → `/api/v1` route (authenticate, parse, call one feature function) → data access
→ Postgres function → audit row in the same transaction. Issuing an invoice also calls the
signer inside the issuing transaction (plan E4; confirmed by spike 3, D-8). Amounts follow the
one VAT rule (D-13).
