# Test strategy

Layers and tools: plan E9. Rules: `docs/CODING_STANDARDS.md` section 7. This file records what
exists today and which named check is still to be built, and in which step.

## Suites that exist (Step 1)

| Suite | Command | Where the tests live |
|---|---|---|
| Unit (Vitest) | `npm run test:unit` | `apps/web/src/**/*.test.ts`, `tools/**/*.test.ts`, `packages/**/*.test.ts` |
| Database (pgTAP) | `npm run db:test` | `supabase/tests/database/*.test.sql`; every constraint and trigger is named in one (`tools/checks/database-coverage.ts`) |
| Integration (Vitest, local database, as `app_server`) | `npm run test:int` | `apps/web/src/server/api-tests/`, `packages/money/src/sql-cross-check.int.test.ts`, spike 3 |
| End-to-end (Playwright) | `npm run test:e2e` | `apps/web/e2e/*.spec.ts` |
| Android (JUnit, Android Lint) | `npm run android:check` | `spikes/4-hello-receipt/app/src/test/` until Step 5 |
| Signer (PHPUnit) | `npm run signer:check` | `services/zatca-signer/tests/` |
| Guard | `npm run guard` | `tools/guard/` |
| Host build (CI job `host-build`) | in a clean clone: `npm install` then `npm run build` inside `apps/web` | `.github/workflows/ci.yml` |
| Repository checks | `npm run check:repo` | `tools/checks/` |

Not yet present: API route tests against the local database (Step 2; the integration suite so far
holds spike 3 and the health check), the cashier app's own tests (Step 5), and the ZATCA validator
job in CI (Step 3: it needs the newer SDK from ZATCA's developer portal, see D-12).

## Checks named in the standards: built or scheduled

| Rule | Check | State |
|---|---|---|
| MON-1 | lint bans on `parseFloat`, `toFixed`, `Math.round/floor/ceil/trunc` | built (`eslint.config.mjs`) |
| MON-1, DB-2 | pgTAP scan for forbidden column types | built (`catalog_rules.test.sql`) |
| MON-2 | lint ban on amount arithmetic outside `packages/money`; purity check | built (`eslint.config.mjs`, `tools/checks/money-purity.ts`) |
| MON-3 to MON-8 | golden files, property tests, brand tests; SQL cross-check test | built in `packages/money`; SQL cross-check in `packages/money/src/sql-cross-check.int.test.ts` |
| DB-4 | pgTAP scan for cascading foreign keys | built (`catalog_rules.test.sql`); index scan in Step 2 |
| DB-12 | pgTAP: RLS on every table, no client grants, no client-executable function; config check | built |
| DB-13 | pgTAP: definer functions pin an empty `search_path` | built |
| DB-14 | guard (merged migration edited); migration name and header check; reset from zero | built |
| API-1 | one route wrapper; every route declares who may call it | built (`apps/web/src/server/http/route.ts`, `api-tests/`) |
| API-10 | no caching or edge runtime under `/api`; header test | built (`tools/checks/api-cache.ts`, e2e) |
| TS-1 | strict flags only in `tsconfig.base.json` | built (`tools/checks/tsconfig-flags.ts`) |
| TS-2 to TS-9 | ESLint, zero warnings | built (`npm run lint`) |
| ERR-5 | `no-console` | built |
| ERR-6 | logger redaction test | built (`apps/web/src/server/logging/logger.test.ts`) |
| SEC-1 | lint ban on `process.env`; secret scan; env example check | built; a scan of the build output is still to do (Step 6) |
| SEC-4 | lint ban on `Math.random` | built |
| SEC-9 | lint ban on `dangerouslySetInnerHTML` | built |
| SEC-10 | header test | built (e2e "every response carries the baseline security headers") |
| TST-1 | guard; lint rules against focused and disabled tests | built |
| TST-2 | outcome-to-test map check | built (`tools/checks/outcomes.ts`) |
| TST-4, TST-5, TST-7 | Vitest lint rules, no module mocks, no sleeps | built |
| TST-8 | coverage and mutation thresholds on `packages/money` | built (`npm run test:money-coverage`, `npm run test:mutation`) |
| TST-9 | guard (golden file changed) | built |
| ERR-1, ERR-4, TST-12 | catalogue entries complete; every database error code mapped | built (`apps/web/src/server/errors/database-error.test.ts`) |
| CODE-1 | packages import nothing from the app; the money package is pure | built (`eslint.config.mjs`, `tools/checks/money-purity.ts`) |
| CODE-2 | size limits; no catch-all file names | built |
| CODE-4 | unused-export check | not built yet: TypeScript's unused-locals check covers files; an export check is added in Step 4 |
| CODE-5 | formatter check | built (`npm run format:check`) |
