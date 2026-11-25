# Architecture

Summary of how the system fits together. The plan (`docs/CASHIER_PLAN_V1.md`, Part E) holds the
reasoning; `docs/DECISIONS.md` holds every departure from it.

## Parts

| Part | Folder | State after Step 1 |
|---|---|---|
| API and owner panel (Next.js) | `apps/web` | skeleton: `/api/health` with a database check, Arabic RTL layout, validated env module, one `pg` pool |
| Cashier app (Kotlin) | `apps/android` | rules and Step 1 decisions; the proven toolchain and receipt printing live in `spikes/4-hello-receipt` |
| ZATCA signer (PHP) | `services/zatca-signer` | skeleton: front controller and health handler; library chosen (D-12) |
| Money and VAT arithmetic | `packages/money` | built in Step 2 |
| API contract (OpenAPI) | `packages/contracts` | built in Step 2 |
| Database (Supabase Postgres) | `supabase` | private schema `app`, pgTAP guardrail tests |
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
