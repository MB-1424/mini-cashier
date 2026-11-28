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
| local | Supabase CLI (Docker); the app connects as `app_server` | `npm run dev` (bench at `/bench`) | working |
| staging | Supabase project `mini-cashier-staging` (linked; migrations applied with `npx supabase db push --remote`) | Vercel project `mini-cashier`, root directory `apps/web`; variables `APP_ENV=staging`, `DATABASE_URL` (transaction pooler, port 6543) | all migrations up to 20261128092000 applied on 2026-11-28 (Step 2); waiting for the owner's Step 2 settings above |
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

### Staging settings for Step 2 (owner, one time)

Since Step 2 the server connects as the least-privilege role `app_server` (D-19) and needs
three more variables. Secrets are typed only into Vercel or psql, never into a chat, a file in
the repository, or the Supabase SQL editor (its history and `pg_stat_statements` keep the text
of `ALTER ROLE ... PASSWORD`).

1. **Password for `app_server`.** Make a long random password in a password manager. In a
   terminal: `psql "<the Session pooler connection string from Supabase, Connect>"`, enter the
   `postgres` database password, then type `\password app_server` and enter the new password
   twice. psql sends only its SCRAM hash. Type `\q` to leave.
2. **`DATABASE_URL` in Vercel** (Production and Preview): the Transaction pooler string from
   Supabase, Connect, with the user changed from `postgres.<project-ref>` to
   `app_server.<project-ref>` and the new password, percent-encoded, in place of
   `[YOUR-PASSWORD]`. No `sslmode` in the string. Build it with the script in "Building
   DATABASE_URL" below rather than by hand.
3. **`PIN_PEPPER` in Vercel** (Production and Preview): at least 32 random characters from the
   password manager. Never change it later: every stored PIN would stop working.
4. **`DATABASE_CA_CERT` in Vercel**: see the next section.
5. **`BENCH_SETUP_TOKEN` in Vercel** (Preview only, never Production): at least 24 random
   characters. It is typed into the bench page's setup box.
6. Redeploy the preview; `/api/health` must answer `database: ok`.

### Building DATABASE_URL (passwords with special characters)

Lesson from the Step 2 staging setup (2026-11-28): the `app_server` password had special
characters, so the URL with the raw password in it was rejected, and pasting the password into
a terminal prompt failed as well. Inside a URL, characters such as `@ : / ? # % [ ] &` must be
percent-encoded. The script `npm run database-url` does this and never prints the secret.

1. Supabase, the project, Connect: copy the **Transaction pooler** string (port 6543). Keep it
   as Supabase shows it, still holding the text `[YOUR-PASSWORD]`; never type the password
   into a command, because the shell keeps a history.
2. Download the certificate as in "Database certificate authority" below (step 1).
3. In the password manager, copy the `app_server` password to the clipboard.
4. In a terminal at the repository root (macOS):
   `npm run database-url -- --ca <path to the certificate file> '<the string from step 1>'`
   (the single quotes are needed).
5. The script reads the password from the clipboard, changes the user to
   `app_server.<project-ref>`, encodes the password, connects with verified TLS exactly as the
   server does, and checks that it is connected as `app_server`. Only then does it put the
   finished URL on the clipboard. It prints the user, host and port, never the password or the URL.
   On a failure it copies nothing and prints the reason (for example `28P01`, wrong password).
6. Paste the clipboard into Vercel as `DATABASE_URL`, then copy something harmless so that the
   clipboard no longer holds the password.

The script refuses, with a message, a string that already contains a password, the Session
pooler or a direct host, an `sslmode` parameter, a clipboard that holds a URL or more than one
line, and text shorter than 12 characters. Code: `tools/database-url/`.

### Test bench (staging)

Open `<preview URL>/bench`. Type the bench token, press the setup button: it makes a fresh
dummy store and shows a cashier code, PIN and enrolment code. Then enrol and sign in, enter
quantities, create the sale, and pay cash or card, send the same confirmation twice, or
cancel. Every reply of the server is shown as it arrived. Invoices are not signed until
Step 3. The bench answers 404 in production and wherever `BENCH_SETUP_TOKEN` is not set.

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
