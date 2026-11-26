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
| staging | Supabase project `mini-cashier-staging` (linked; migrations applied with `npx supabase db push --remote`) | Vercel project `mini-cashier`, root directory `apps/web`; variables `APP_ENV=staging`, `DATABASE_URL` (transaction pooler, port 6543) | database migrated on 2026-11-25; the owner confirmed `/api/health` on the preview of 3e6a8b9 (status ok, database ok) |
| production | not created | not created | Step 6 |

## Staging: apply migrations

1. `npx supabase migration list --remote` shows what is applied on `mini-cashier-staging`.
2. `npx supabase db push --remote --dry-run` shows what would be applied.
3. `npx supabase db push --remote` applies it. The agent runs this only when the owner asked for it.

Owner rule (2026-11-25): on staging the agent may confirm a migration itself when the owner asked
for the work. **On the production database the agent never confirms a migration itself**: it
shows the dry run, stops, and waits for the owner's explicit approval.

After `supabase link`, the files under `supabase/.temp/` name the hosted image versions; on the
owner's Mac `postgres-version` is set back to the local image (D-7).

## Hosting (Vercel)

Project `mini-cashier`, Root Directory `apps/web`. With that setting Vercel runs `npm install` and
`npm run build` inside `apps/web`, and `npm install` there installs only what
`apps/web/package.json` declares. Everything the web build needs is therefore declared in that
file, not only at the repository root. The CI job `host-build` repeats the two commands on a clean
checkout. To repeat them by hand: clone the repository into an empty folder, then in `apps/web`
run `CI=1 npm install` and `CI=1 npm run build`.

The Node version comes from `engines.node` in `apps/web/package.json` (24.x); Vercel prints a
notice that this overrides the project setting, which is expected.

### Database certificate authority (D-14)

A hosted deployment does not start without `DATABASE_CA_CERT`. One-time setup per Supabase
project (the certificate is public, not a secret):

1. Supabase dashboard, the project, Database Settings page, section "SSL Configuration":
   download the certificate (the file is named like `prod-ca-2021.crt`).
2. Vercel, project `mini-cashier`, Settings, Environment Variables: add `DATABASE_CA_CERT` with
   the whole text of that file, from its first line ("BEGIN CERTIFICATE") to its last line
   ("END CERTIFICATE"), dashes included, for Production and Preview. Redeploy.
3. When `/api/health` answers `database: ok`, switch on "Enforce SSL on incoming connections" in
   the same Supabase section. Existing connections without SSL are closed at once; ours use SSL.

When a health check fails, the server log holds the line `health.database_unreachable` with an
`errorCode`: `SELF_SIGNED_CERT_IN_CHAIN` or `UNABLE_TO_VERIFY_LEAF_SIGNATURE` means the wrong or
an incomplete certificate; `ERR_TLS_CERT_ALTNAME_INVALID` means the host in `DATABASE_URL` is not
the pooler host; `28P01` means a wrong password.

If `/api/health` answers `database: unreachable` on a deployment: check that `DATABASE_URL` is set
for that environment (Preview as well as Production), that it is the transaction pooler URL
(port 6543), that a password with special characters is URL-encoded, and that the URL carries no
`sslmode` parameter (the server sets TLS itself, and node-postgres would drop the certificate
check if the URL carried one, D-14).

## Procedures still to be written

Onboarding with ZATCA, a document that will not report, a lost device, restore from backup and
releasing an app update are written in the steps that build them (plan Step 3 and Step 6).
