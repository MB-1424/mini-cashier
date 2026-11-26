# Coding standards: API, database, money, errors, security, tests

Rulebook for the TypeScript/Next.js API, Postgres/SQL, money code and test code. Android rules are in
`apps/android/CLAUDE.md`; PHP signer rules are in `services/zatca-signer/CLAUDE.md`.

How to read a rule:
- `[fixed On]`: an outcome (plan Part D) or a process rule (plan Part C) depends on it. The better-way rule in the
  root `CLAUDE.md` does not apply. Changing it needs the owner's approval.
- `[advisory]`: the recommended default. You may replace it under the better-way rule, with a `docs/DECISIONS.md` entry.
  `[advisory, serves On]` means the method is free but the outcome and its test stay.
- "Check" names what enforces the rule. Where a check does not exist yet, build it in Step 1 (guardrails) or in the
  step that introduces the code. A rule without a check is a gap: add the check or record why not.
- Tool names, lint rule ids and versions below come from research on 2026-11-23 and were not executed.
  Confirm each against the pinned version in Step 1 and record the versions as decision D-1.

## 0. Version-sensitive facts (confirm in Step 1)

Habits from older tutorials are wrong for the versions seen in research (TypeScript 6.0, Next.js 16, Zod 4):
- Next.js: `middleware.ts` is renamed `proxy.ts` (Node runtime only); `cookies()`, `headers()`, `params` and `searchParams`
  must be awaited; `GET` Route Handlers are dynamic by default; `next lint` is removed, so lint runs through the ESLint CLI.
- Next.js docs for the installed version are in `node_modules/next/dist/docs/`. Use them as the authority for Next APIs.
- TypeScript: `baseUrl`, `moduleResolution: "node"` and `target: "es5"` are deprecated; `types` defaults to `[]`.
- ESLint: flat config only; legacy `.eslintrc` is dropped by ESLint 10.
- Zod 4: `z.strictObject`, top-level `z.email()`, `z.uuid()`; `z.object` strips unknown keys silently.
- Supabase: use publishable and secret keys (`sb_publishable_…`, `sb_secret_…`); the legacy `anon` and `service_role` JWT keys are being retired.
- Errors: RFC 9457 replaces RFC 7807. Password hashing: bcrypt is legacy-only in OWASP guidance.

## 1. Money

- **MON-1** `[fixed O2]` Amounts are integer halalas: `bigint` columns in Postgres, a branded `Halalas` type in TypeScript. No `real`, `double precision` or `money` column anywhere; no `parseFloat`, `toFixed` or `Math.round` on an amount.
  Why: floating point loses halalas.
  Check: pgTAP scan of `information_schema.columns` for forbidden types; lint bans on those functions; brand type test.
- **MON-2** `[fixed O2, O3]` TypeScript money arithmetic exists only in `packages/money`. The package is pure: no I/O, no clock, no randomness, no import from the app.
  Why: a rule written once cannot disagree with itself.
  Check: lint ban `moneyArithmetic` in `eslint.config.mjs` (arithmetic on any `...Halalas` name outside the package); `tools/checks/money-purity.ts`.
- **MON-3** `[fixed O3]` One VAT rule: decision D-13, approved by the owner on 2026-11-25 (the plan's E3 rule with the item price stated for the line's quantity; full text in `spikes/2-vat-rule/README.md`). Round only where the rule says; each rounding point has a comment citing the rule. No extra rounding "to be safe".
  Why: every document must reconcile and pass ZATCA's validator.
  Check: golden files; property tests; validator run (O14).
- **MON-4** `[advisory, serves O3]` One named rounding function does all rounding (half-up integer division; an explicit, tested rule for negative values). `bigint` division truncates toward zero, so half-up is written out.
  Why: two rounding implementations drift.
  Check: `packages/money/src/divide-half-up.test.ts` (ties, and negative values are refused); lint ban on `Math.round/floor/ceil/trunc`.
- **MON-5** `[fixed O3]` SQL that verifies totals uses the same integer formula as TypeScript, not `round(numeric)`.
  Why: the database must reject exactly what the package would not produce.
  Check: `packages/money/src/sql-cross-check.int.test.ts` (sampled amounts through SQL and TypeScript); `supabase/tests/database/money_functions.test.sql`. The golden baskets run through the SQL totals check when the tables exist.
- **MON-6** `[advisory]` `Halalas`, `BasisPoints`, `Quantity` and every id type are separately branded. Brands are created only by a parser or a constructor function.
  Why: a quantity cannot be passed where money is expected.
  Check: "does not let a quantity, a rate or a plain bigint stand in for money" in `packages/money/src/halalas.test.ts`.
- **MON-7** `[advisory, serves O2]` The VAT rate is integer basis points (`1500`), never `0.15`. Quantities are whole units with `CHECK (qty > 0)`.
  Why: keeps every operand an integer. Check: schema constraint and pgTAP test.
- **MON-8** `[advisory]` Any split of an amount uses one `allocate(total, weights)` function whose parts always sum to `total`, with the remainder distributed deterministically.
  Why: partial refunds must not lose a halala. Check: property test "returns parts that sum to the total" in `packages/money/src/money.property.test.ts`.
- **MON-9** `[advisory]` Currency is explicit: `currency = 'SAR'` on every money-bearing document row and API object, with `CHECK (currency = 'SAR')`.
  Why: a second currency can never be mixed in silently. Check: pgTAP test.
- **MON-10** `[advisory]` On the wire, money is an integer JSON number in a field named with its unit (`total_halalas`). Never a decimal or a formatted string. In memory an amount is a branded `bigint` (D-16); it crosses JSON only through `halalasToInteger` and `halalasFromInteger`; never `JSON.stringify` a raw `bigint`.
  Why: `JSON.stringify` throws on `bigint`, and decimals invite floats. Check: contract test; schema uses integer validation with bounds.
- **MON-11** `[advisory, serves O12]` Formatting is presentation and lives outside `packages/money`: integer-to-string conversion, explicit locale, explicit numbering system and two fraction digits. The receipt and the ZATCA XML use one fixed-format function. Ask the owner whether receipts use Latin or Arabic-Indic digits.
  Why: runtime locale defaults vary. Check: golden tests on formatted output.
- **MON-12** `[fixed O1]` The device and the panel never compute a price, VAT or total; they display server values.
  Why: one calculator. Check: forged-value API tests; Android architecture test.

## 2. Database and SQL

- **DB-1** `[fixed O3]` Invariants live in the schema: columns are `NOT NULL` unless absence is a real state; named `CHECK`, `UNIQUE` and foreign keys; same-row arithmetic is a `CHECK`; totals that span rows are re-verified by a constraint trigger deferred to commit.
  Why: a calculation bug cannot be stored.
  Check: one pgTAP `throws_ok` per constraint and trigger (confirm function names against pgTAP docs).
- **DB-2** `[advisory]` Types: `timestamptz` (never `timestamp`), `text` plus a length `CHECK` (never `char(n)` or `varchar(n)`), identity or uuid keys (never `serial`).
  Why: PostgreSQL "Don't Do This" list. Check: pgTAP catalog scan.
- **DB-3** `[advisory]` Every table has `id`, `store_id not null` with a foreign key, and `created_at timestamptz not null default now()`.
  Why: plan A5 keeps `store_id` for a later second shop. Check: pgTAP `has_column` style tests.
- **DB-4** `[advisory]` Foreign keys on financial tables use `ON DELETE RESTRICT`; no `CASCADE` in V1; every referencing column is indexed.
  Why: financial rows must not disappear through a parent. Check: pgTAP catalog query.
- **DB-5** `[advisory]` Every constraint is named `<table>_<columns>_<kind>` (`pkey`, `fkey`, `key`, `check`).
  Why: the name maps a database error to a catalogue code (ERR-4). Check: mapping test in ERR-4 fails for an unmapped name.
- **DB-6** `[fixed O5]` Issued documents, their lines, ZATCA submissions and audit rows are immutable: `BEFORE UPDATE OR DELETE` and `BEFORE TRUNCATE` triggers raise, and `UPDATE`, `DELETE`, `TRUNCATE` are revoked from every application role. Sale lines store the item name and price at sale time.
  Why: issued tax documents may never change; editing an item must not change a past sale.
  Check: pgTAP per table and per role, plus an "edit item, old sale unchanged" test.
- **DB-7** `[fixed O6]` Invoice numbers come from one counter row per store, locked with `SELECT … FOR UPDATE`; never a sequence. A failed issue rolls back and uses no number. `UNIQUE (store_id, invoice_number)` backs it.
  Why: sequences cannot be gapless.
  Check: 50-concurrent-confirmation test asserting no gap, no duplicate, counter equals document count.
- **DB-8** `[fixed O7]` A forked hash chain cannot be stored: a database constraint enforces it (default `UNIQUE (store_id, previous_hash)`), and each document's previous hash equals its predecessor's hash.
  Why: ZATCA chain integrity. Check: pgTAP fork test; chain walk in the concurrency test.
- **DB-9** `[advisory, serves O4, O6, O8]` One business operation is one Postgres function in one transaction (sale, payment, issue, cancel, credit note). TypeScript never issues a multi-statement money write.
  Why: partial writes are impossible. Check: lint ban on direct table writes from TypeScript; integration tests.
- **DB-10** `[advisory]` Lock order is always counter row, then sale row, then anything else, stated in a comment at the top of each write function. Stay on Read Committed; any path using Serializable needs a generic retry on SQLSTATE `40001`.
  Why: consistent lock order prevents deadlocks. Check: concurrency test.
- **DB-11** `[advisory]` The signer is called while the counter lock is held (plan E4), so the issuing transaction sets a lock timeout and a statement timeout. Step 1 spike 3 measures this pattern and the result is recorded.
  Why: a slow signer would otherwise block all issuing. Check: slow-and-failing fake signer test.
- **DB-12** `[fixed O13]` Clients cannot reach tables: application tables and functions are in a schema that is not exposed through the Data API; row level security is enabled on every table; `anon` and `authenticated` hold no privileges; only the server role can execute functions.
  Why: the API is the only door.
  Check: pgTAP catalog assertions (RLS on every table, no grants to those roles, no function executable by `public`).
- **DB-13** `[fixed O13]` Functions are `security invoker` by default. A `security definer` function sets `search_path = ''`, uses fully qualified names, and revokes from `public` then grants explicitly in the same migration.
  Why: a definer function with a loose search path is a privilege escalation. Check: pgTAP over `pg_proc`.
- **DB-14** `[fixed C6]` Schema changes are forward-only migration files, one concern per file, each starting with a comment: what, why, risk, how to verify. A merged migration is never edited. A reset from zero must pass.
  Why: the database history must be replayable. Check: `npm run guard`; `tools/checks/migrations.ts`; `npm run db:test` resets from zero.
- **DB-15** `[advisory]` Triggers are used only for immutability and deferred invariant checks. Business logic lives in explicit functions.
  Why: hidden trigger logic makes the write path unreadable. Check: review against this rule.
- **DB-16** `[fixed O11]` Every state change writes its audit row inside the same write function and transaction.
  Why: an audit trail with gaps proves nothing. Check: pgTAP test per write function.
- **DB-17** `[fixed O8, O10]` A sale is `paid` if and only if its invoice exists; payments equal the amount payable; a credit note cites one invoice of the same store; refunds never exceed the quantity or amount sold. All enforced in the database.
  Why: these are the document rules. Check: pgTAP negative test for each.
- **DB-18** `[advisory]` pgTAP style: one file per table or behaviour; `begin`, `plan`, assertions, `finish`, `rollback`; each description states the business rule; test the allowed and the denied path for each role.
  Why: tests read as the specification. Check: review; guard counts tests.
- **DB-19** `[advisory]` SQL hygiene: lower-case names with underscores; time ranges as `>= start and < end`; `NOT EXISTS` instead of `NOT IN`; no dynamic SQL unless it uses `format()` with `%I` / `%L` and a comment says why.
  Why: avoids known Postgres traps and injection. Check: review; grep for `execute` in migrations.

## 3. API (Next.js Route Handlers)

- **API-1** `[fixed O13]` Every Route Handler authenticates and authorises in server-only code close to the data. `proxy.ts` and layouts are never the security boundary. Server modules that touch the database, secrets or auth start with `import 'server-only'`.
  Why: every handler is a public endpoint.
  Check: one shared route wrapper that cannot be used without an auth declaration; tests call each route unauthenticated, with the wrong role, and for the wrong store.
- **API-2** `[advisory]` A route file does only this, in order: authenticate, parse input, call one feature function, map the result to a response. No SQL, no arithmetic, no `process.env`.
  Why: thin routes are auditable. Check: import restrictions on route files.
- **API-3** `[fixed O1]` Store, actor, role, prices, totals and issue time come from the verified session and the server. A request field that tries to set one is rejected.
  Why: device values change nothing. Check: strict schemas plus tests sending forged fields.
- **API-4** `[advisory, serves O13]` Body, params, query and headers are parsed by a strict schema (unknown keys rejected) before any logic. No coercion on money or quantity. Body size, array length and string length are capped; JSON only.
  Why: unknown input in a financial API is a client bug. Check: wrapper requires a schema; tests for 413, 415 and 422.
- **API-5** `[fixed O4]` Every state-changing POST requires an `Idempotency-Key` (UUID). The key, a payload fingerprint and the response are stored in the same transaction as the sale, with a `UNIQUE` constraint. Keys are never pruned.
  Why: one request id gives one sale, one document, one counter value.
  Check: replay test and concurrent-same-key test.
- **API-6** `[advisory]` Idempotency responses: missing key 400; same key with a different payload 422; same key still in flight 409; same key completed replays the original status and body.
  Why: matches the IETF draft and common practice. Check: one test per case.
- **API-7** `[advisory]` Every non-2xx response is `application/problem+json` (RFC 9457) with `code` and `requestId`, built by one helper. Validation failures add an `errors` list with JSON pointers.
  Why: one error shape for both clients. Check: contract test over every operation.
- **API-8** `[advisory]` The OpenAPI document in `packages/contracts` is the single source. TypeScript and Kotlin types are generated from it and never edited by hand.
  Why: the device and the server cannot drift. Check: CI regenerates and fails on a diff; response contract test.
- **API-9** `[advisory]` `/api/v1` changes are additive only. Removing or renaming a field, or changing a meaning, needs `/api/v2`.
  Why: an installed app must keep working. Check: contract diff in review.
- **API-10** `[advisory]` Nothing under `/api` is cached: no `revalidate`, no `force-static`, no `use cache`; every response sends `Cache-Control: no-store`. Node runtime only.
  Why: financial data must never be served stale or to the wrong user. Check: `tools/checks/api-cache.ts`; header test per route.
- **API-11** `[advisory]` Lists use cursor pagination on an immutable key with a fixed maximum `limit`. Timestamps on the wire are ISO 8601 UTC.
  Why: offsets shift as invoices are appended. Check: pagination test with inserts between pages.
- **API-12** `[advisory]` The owner panel reads and writes through the same feature functions as the API. A rule never exists in two places.
  Why: plan E2. Check: import-boundary rule (CODE-1).

## 4. TypeScript

- **TS-1** `[advisory]` `tsconfig`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `erasableSyntaxOnly`, `verbatimModuleSyntax`. Confirm which flags Next.js overrides.
  Why: `strict` alone leaves index reads and optional properties unchecked.
  Check: `npm run typecheck`; `tools/checks/tsconfig-flags.ts` (in `npm run check:repo`). Relaxing a flag to get green breaks root `CLAUDE.md` section 2, item 5.
- **TS-2** `[advisory]` ESLint with typescript-eslint `strictTypeChecked` and `stylisticTypeChecked`, exact version pinned, zero warnings allowed. Enable by hand `switch-exhaustiveness-check` and `consistent-type-imports` (they are in no preset).
  Why: the strictest machine check replaces the code review the owner cannot do. Check: `npm run lint` in CI; exact pins by `tools/checks/pinned-versions.ts`.
- **TS-3** `[advisory]` No `any`, no non-null `!`, no `@ts-ignore` or `@ts-nocheck`. `@ts-expect-error` needs a description. `as` only in the boundary parse layer with a comment. No inline `eslint-disable` comment: an exception is a file-pattern block in `eslint.config.mjs` with a comment that says why (D-4).
  Why: each is a hole in the type system. Check: lint rules; `linterOptions.noInlineConfig` in `eslint.config.mjs`.
- **TS-4** `[advisory]` No `enum`: use string-literal unions or `as const` objects with the same values as the Postgres `CHECK`. Every `switch` over a union ends in `default: assertNever(x)`.
  Why: a new status breaks compilation where it must be handled. Check: `switch-exhaustiveness-check`; a test comparing TypeScript and database value lists.
- **TS-5** `[advisory]` Every promise is awaited or explicitly handled.
  Why: a dropped promise is a lost write. Check: `no-floating-promises`, `no-misused-promises`.
- **TS-6** `[advisory]` Expected business failures are returned as a discriminated union (`ok: true` with a value, or `ok: false` with a catalogue error). `throw` is for bugs and infrastructure failures and is caught once at the route boundary. Throw only `Error` objects.
  Why: callers must handle every expected failure. Check: `only-throw-error`; exhaustive switches.
- **TS-7** `[advisory]` Named exports only, except files where Next.js requires a default export.
  Why: one import pattern. Check: lint rule with that exception.
- **TS-8** `[advisory, serves O1]` Application code gets time and ids only through injected `Clock` and `IdGenerator`. Issue time comes from the database clock.
  Why: deterministic tests; server-only issue time. Check: lint ban on `Date.now`, `new Date()` and `randomUUID` outside the two providers.
- **TS-9** `[advisory]` Immutable by default: `const`, `readonly` fields, read-only array parameters; functions do not mutate their arguments.
  Why: fewer hidden state changes. Check: `prefer-readonly`, `no-param-reassign`.

## 5. Errors and logging

- **ERR-1** `[advisory]` One error catalogue: each entry has a stable `code`, HTTP status, English title, Arabic user message and a `retryable` flag. A shipped code is never renamed or removed.
  Why: clients switch on the code. Check: test for unique codes, each present in the OpenAPI document; snapshot test on the catalogue.
- **ERR-2** `[fixed O13]` Clients receive the code and a safe detail. Stack traces, SQL, table names, raw Postgres messages and secrets never leave the server. Clients look up the Arabic text by code.
  Why: no internals or secrets leak. Check: tests asserting error bodies for forced failures.
- **ERR-3** `[advisory]` A `catch` either rethrows, converts to a catalogue error, or logs and returns a failure. It never returns a success value and is never empty.
  Why: a swallowed error in money code hides a wrong sale. Check: `no-empty`; review.
- **ERR-4** `[advisory]` Database errors are translated in one function: SQLSTATE plus constraint name or raised code maps to a catalogue code. Unknown errors become `INTERNAL` and raise an alert.
  Why: one place to audit. Check: table-driven test covering every named constraint.
- **ERR-5** `[advisory]` One logger writes one JSON object per line with a stable event name, request id, store, actor, role, device, route, status, duration and error code. No `console.*` in server code.
  Why: a support case can be traced. Check: `no-console`; `apps/web/src/server/logging/logger.test.ts`.
- **ERR-6** `[fixed O13]` The logger redacts keys matching pin, password, token, secret, authorization, cookie, key, certificate and otp. Request and response bodies are never logged whole.
  Why: no secret in the logs. Check: "blanks the value under the key" and "never writes a secret, even when a caller passes one" in `apps/web/src/server/logging/logger.test.ts`.
- **ERR-7** `[advisory]` Request id: accept `X-Request-Id` when it is a valid UUID, otherwise generate one; return it in the response header and the problem body; pass it to the Postgres function (stored on the audit row) and to the signer.
  Why: end-to-end tracing. Check: integration test.
- **ERR-8** `[advisory]` Sign-in failures return one code and one message for unknown user, wrong PIN, disabled user and locked account. The real reason is only logged.
  Why: no account probing. Check: test comparing the four responses.
- **ERR-9** `[advisory]` The audit log (database, same transaction) and the application log (diagnosis) are separate. No invariant depends on the application log.
  Why: logs can be lost. Check: DB-16 tests.

## 6. Security

- **SEC-1** `[fixed O13]` Secrets and env are read in one module that validates them at startup and fails when one is missing. No `process.env` elsewhere. Nothing secret is `NEXT_PUBLIC_`, committed, logged, returned or in a test snapshot.
  Why: no secret in the repository, the app or the logs.
  Check: lint ban on `process.env`; secret scan in CI; build-output scan for `sb_secret_`.
- **SEC-2** `[advisory]` PINs are hashed with Argon2id at or above the OWASP minimum (m = 19456 KiB, t = 2, p = 1), with a pepper kept in the server env, stored in PHC format, verified with the library's verify function. Choose the library and benchmark it on the real deployment before relying on it.
  Why: a short PIN is weak if the table leaks. Check: test that parameters are not below the minimum.
- **SEC-3** `[advisory, serves O13]` A user locks after 5 failed PIN attempts (plan E6). The counter is incremented in the same database transaction as the check. Decide PIN length and trivial-PIN rejection with the owner in Step 2.
  Why: lockout is the real protection of a short PIN. Check: lockout test, including concurrent attempts.
- **SEC-4** `[advisory, serves O13]` Device and session tokens are 32 random bytes from the platform crypto API, shown once, stored only as a hash, compared in constant time. Never `Math.random`.
  Why: a leaked table yields no usable token. Check: lint ban on `Math.random`; test that no raw token is stored.
- **SEC-5** `[fixed O13]` Every request re-checks that the user is enabled, the device is not revoked, and the role may perform the action.
  Why: a disabled user or revoked device cannot sell; a cashier cannot do owner actions. Check: one test per role and state.
- **SEC-6** `[advisory]` Sign-in and enrolment are rate-limited per device token and per IP. The counter lives in Postgres or a provider feature, not in memory. Respond 429 with `Retry-After`.
  Why: serverless functions share no memory. Check: test that hits the limit.
- **SEC-7** `[advisory]` SQL is parameterised only. No string-built SQL in TypeScript.
  Why: injection. Check: lint ban on template literals passed to raw query calls.
- **SEC-8** `[advisory]` The server calls only the signer and ZATCA URLs taken from validated env. It never fetches a URL from a request.
  Why: server-side request forgery. Check: review; env schema allow-list.
- **SEC-9** `[advisory]` No `dangerouslySetInnerHTML`. CSV export neutralises cells that begin with `=`, `+`, `-` or `@`.
  Why: script and formula injection. Check: lint rule; CSV test with such an item name.
- **SEC-10** `[advisory]` Security headers are set once: HSTS, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, a referrer policy.
  Why: baseline hardening. Check: header test.
- **SEC-11** `[advisory]` Refund, PIN reset, role change and device revoke require a fresh owner session with a recent second factor.
  Why: these move money or change access. Check: test with a stale session.
- **SEC-12** `[advisory]` A new dependency needs a `docs/DECISIONS.md` entry: name, purpose, maintenance status, licence. Prefer the platform when it suffices.
  Why: each dependency is attack surface the owner cannot review. Check: review of manifest diffs at end of step.

## 7. Tests

- **TST-1** `[fixed C4]` New behaviour ships with its tests in the same branch. A bug fix starts with a failing test. No test is deleted, skipped, weakened or focused with `.only`.
  Why: tests are the owner's only safety net. Check: `npm run guard`; lint rules `vitest/no-focused-tests` and `vitest/no-disabled-tests`.
- **TST-2** `[fixed D]` Every outcome O1–O15 maps to at least one named test in `docs/OUTCOMES.md`. Those test names do not change without updating the file.
  Why: the outcome list must stay provable. Check: `tools/checks/outcomes.ts` (in `npm run check:repo`).
- **TST-3** `[advisory]` One behaviour per test, named after the behaviour: "rejects a refund larger than the remaining quantity". Not "works" or "test 1".
  Why: a failing name tells the owner what broke. Check: review.
- **TST-4** `[advisory]` Arrange, act, assert, with one act. No `if`, loops or `try` in a test body (parameterise instead). Every test asserts something.
  Why: logic in tests hides bugs. Check: lint rules from the Vitest ESLint plugin (confirm names).
- **TST-5** `[advisory, serves O1–O13]` API tests run against the local Supabase database with the real migrations. Fakes exist only at declared seams: `ZatcaProvider`, `PaymentProvider`, `Clock`, `IdGenerator`. No mock of the database or of our own modules.
  Why: a mock cannot catch a broken constraint. Check: lint ban on module mocks of internal paths.
- **TST-6** `[advisory]` Tests build their own data through factories with valid defaults and unique ids. No test depends on another test, on order, or on the seed file.
  Why: tests can run in parallel. Check: random order where the runner supports it.
- **TST-7** `[advisory]` Tests set the clock explicitly and restore it afterwards. No sleep-based waiting: poll a condition with a timeout.
  Why: flaky tests teach people to ignore red. Check: lint ban on sleeps in test sources.
- **TST-8** `[fixed Step 2]` `packages/money` has 100% branch coverage and a mutation score of at least 85 (plan E9). Its property tests run with a fixed, recorded seed; every shrunk counterexample becomes a permanent example test.
  Why: Step 2 is not done without it. Check: `npm run test:money-coverage` (thresholds 100) and `npm run test:mutation` (break at 85), both in CI.
- **TST-9** `[fixed C4]` Golden files under `tests/golden/`: one JSON per case, stable key order, fixed ids and times inside. They are never regenerated automatically, and CI has no update flag.
  Why: a golden change is a business decision for the owner. Check: `npm run guard` (owner approvals: `tools/guard/approvals.json`, D-5).
- **TST-10** `[advisory, serves O4, O6, O7]` Concurrency tests assert on final database state: document count, counter value, no duplicate number, intact chain. Not on timing.
  Why: timing assertions are flaky and prove nothing. Check: the 50-concurrent test.
- **TST-11** `[advisory]` Test code follows the same lint rules as production code.
  Why: weak test code produces false greens. Check: lint covers test folders.
- **TST-12** `[advisory]` There is no global coverage percentage (plan E9). The measure is: every outcome and every error code has a test.
  Why: a percentage rewards filler tests. Check: script cross-referencing the error catalogue with test names.

## 8. Readability and structure

- **CODE-1** `[advisory]` Dependencies point one way: route, then feature logic, then data access, then database functions. `packages/money` and `packages/contracts` import nothing from the app. UI never imports data access.
  Why: one direction keeps changes local. Check: import-boundary lint rule or test.
- **CODE-2** `[advisory]` One job per function and per file, and the file name states the job. No `utils`, `helpers` or `common` files. Extract a helper only if it can be understood without reading its caller.
  Why: small is good, fragments are not. Check: lint limits (D-4: complexity 10, depth 3, 4 parameters, 300 lines per file, 60 per function); `tools/checks/file-names.ts`.
- **CODE-3** `[advisory]` Every exported function, Postgres function and migration has a short header: what it guarantees and why. Inline comments explain why and cite the rule or outcome (`// O6: counter lock first`). No commented-out code; no TODO without a reference.
  Why: the next reader is an agent with no memory. Check: lint on warning comments; review.
- **CODE-4** `[advisory]` No dead or speculative code. An interface with one implementation is allowed only at a declared seam: `PaymentProvider`, `ZatcaProvider`, `ReceiptPrinter`, `Clock`, `IdGenerator`.
  Why: unused generality is cost without benefit. Check: unused-export check.
- **CODE-5** `[advisory]` One way to do each recurring thing: one route wrapper, one error helper, one logger, one database client. Formatting is done by the formatter, never by hand.
  Why: a second way is a defect. Check: formatter check in CI; review.
- **CODE-6** `[advisory]` Names carry units and intent: `priceHalalas`, `rateBp`, `timeoutMs`; booleans start with `is`, `has` or `can`.
  Why: unit mistakes are money mistakes. Check: review.
- **CODE-7** `[advisory]` A step does not change unrelated code. A behaviour change updates the OpenAPI document, the error catalogue and `docs/OUTCOMES.md` in the same branch.
  Why: small diffs and current docs. Check: end-of-step self-review (root section 5, item 6).

## 9. Changing this file

- Replacing an `[advisory]` rule: follow the better-way rule, record the decision, then edit the rule here in the same branch so the file and the code agree.
- A `[fixed]` rule changes only after the owner approves; record the approval date in the decision entry.
- When a rule gets its check, name the check (command, lint rule id or test name) on the rule's "Check" line.
- Do not add a rule that has no way to be checked. Add a rule after the same mistake has happened twice.
