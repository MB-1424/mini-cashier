# Runbook

Read this before any operation on staging or production. Nothing here is run against production
without the owner's approval (CLAUDE.md section 2, item 9).

## Local development

1. Start Docker Desktop.
2. `npm ci`, then `npm run signer:install`.
3. `npm run db:start` starts the local Postgres (database only). `npm run db:stop` stops it.
4. `npm run dev` serves the app on http://localhost:3000; the health check is `/api/health`.
5. `npm run check` runs every check for the whole project.

Local database image: see `docs/DECISIONS.md` D-7.

## Environments

| Name | Database | Hosting | State |
|---|---|---|---|
| local | Supabase CLI (Docker) | `npm run dev` | working |
| staging | Supabase project `mini-cashier-staging` | Vercel | to be linked in Step 1 |
| production | not created | not created | Step 6 |

## Procedures still to be written

Onboarding with ZATCA, a document that will not report, a lost device, restore from backup and
releasing an app update are written in the steps that build them (plan Step 3 and Step 6).
