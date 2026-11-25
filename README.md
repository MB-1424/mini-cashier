# mini-cashier

A small cashier for one VAT-registered shop in Saudi Arabia: a Sunmi handheld app, a Next.js API
and owner panel, Supabase Postgres, and a PHP ZATCA signer.

- The plan and the current status: [`CLAUDE.md`](CLAUDE.md) and [`docs/CASHIER_PLAN_V1.md`](docs/CASHIER_PLAN_V1.md).
- How to run it locally: [`docs/RUNBOOK.md`](docs/RUNBOOK.md).
- Why things are the way they are: [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Quick start

Needs Node 24, Docker Desktop, PHP 8.4 with Composer, and a JDK 17 with the Android SDK for the
Android check (`JAVA_HOME` must point to the JDK).

```
npm ci
npm run signer:install
npm run db:start
npm run check
```
