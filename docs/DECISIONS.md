# Decisions

Newest entry last. Format: plan C7. Record here: every departure from plan Part E, version
choices, new dependencies (SEC-12), spike results and accepted risks.

## D-1 — Toolchain and versions            (2026-11-25, step 1)
Plan said:        Verify current stable versions in Step 1 (plan E1); research on 2026-11-23 saw
                  TypeScript 6.0, Next.js 16 and Zod 4.
Done instead:     Pinned exact versions (`.npmrc` `save-exact`, checked by `npm run check:repo`):
                  Node 24 LTS, npm 11 workspaces; TypeScript 6.0.3; Next.js 16.4.6, React 19.3.1,
                  Zod 4.6.7, server-only 0.0.1; ESLint 10.15.0, @eslint/js 10.0.1,
                  typescript-eslint 8.74.0, @vitest/eslint-plugin 1.6.28, globals 17.14.0;
                  Vitest 5.1.2; Playwright 1.65.1; Prettier 3.10.1; Supabase CLI 3.4.0
                  (Postgres 17). Signer: PHP 8.4 (provisional, see D-6), PHPUnit 13.4.8,
                  PHPStan 2.3.7 with strict-rules 2.1.2, PHP-CS-Fixer 3.95.32.
                  CI actions pinned by commit: checkout v7.0.1, setup-node v7.1.0, setup-php 2.40.0.
Why it is better: These are the current stable releases on the registries on 2026-11-25. All are
                  actively maintained; licences are MIT, except TypeScript and Playwright
                  (Apache-2.0) and PHPUnit (BSD-3-Clause). Nothing is paid.
Future check:     maintenance: upgrades are visible one-line diffs; cost: none; security:
                  `composer audit` runs in CI, an npm audit gate is still to be added (Step 6);
                  lock-in: none; SoftPOS add-on: not affected.
Verified by:      `npm view <package> version` and Packagist on 2026-11-25; the test
                  "rejects the range ^5.1.2" in `tools/checks/pinned-versions.test.ts`.
Rollback:         change the version in the manifest and reinstall.

## D-2 — TypeScript 6.0, not 7.0            (2026-11-25, step 1)
Plan said:        Use the current stable TypeScript.
Done instead:     TypeScript 6.0.3, although 7.0.2 is the newest release.
Why it is better: typescript-eslint 8.74.0 supports TypeScript `>=4.8.4 <6.1.0`. The type-aware
                  lint rules (TS-2: `strictTypeChecked`, no floating promises, exhaustive
                  switches) are the review the owner cannot do; they do not run on 7.0 yet.
Future check:     maintenance: move to 7.x once typescript-eslint supports it; others: none.
Verified by:      `npm view typescript-eslint peerDependencies`; `npm run lint` and
                  `npm run typecheck` green on 6.0.3.
Rollback:         not applicable (this is the conservative choice).

## D-3 — npm workspaces as the package manager            (2026-11-25, step 1)
Plan said:        Monorepo (plan E2); no package manager named.
Done instead:     npm workspaces (`apps/web`, `packages/*`) with a committed `package-lock.json`.
Why it is better: npm ships with Node, needs no extra install on the owner's machine, on CI or
                  on Vercel, and one lockfile covers the repository.
Future check:     maintenance: none extra; lock-in: low (a lockfile can be converted).
Verified by:      `npm ci` in CI; https://docs.npmjs.com/cli/using-npm/workspaces
Rollback:         replace the lockfile and the `workspaces` field.

## D-4 — Lint: no inline disables, and size limits            (2026-11-25, step 1)
Plan said:        TS-3: `eslint-disable` needs a reason. CODE-2: choose size and complexity
                  thresholds in Step 1 and record them.
Done instead:     Inline `eslint-disable` comments are switched off entirely
                  (`linterOptions.noInlineConfig`). An exception is a file-pattern block in
                  `eslint.config.mjs` with a comment. Thresholds: complexity 10, nesting depth 3,
                  4 parameters, 300 lines per file, 60 lines per function (test `describe` blocks
                  are exempt from the function limit). `Math.floor`, `ceil` and `trunc` are banned
                  together with `Math.round` (MON-1). The React hooks and Next.js lint plugins are
                  not installed yet: they matter when client components arrive (Step 4).
Why it is better: Stricter than the rule, with no new dependency: every exception is in one file
                  that can be audited. TS-3 in `docs/CODING_STANDARDS.md` is updated to match.
Future check:     maintenance: a limit that proves wrong is changed here with a new entry.
Verified by:      `npm run lint` (zero warnings allowed);
                  https://eslint.org/docs/latest/use/configure/configuration-files
Rollback:         remove `noInlineConfig` and add a comment-description plugin.

## D-5 — The guard check and owner approvals            (2026-11-25, step 1)
Plan said:        C4: a CI `guard` check fails when the number of tests drops, a test is skipped,
                  a merged migration is edited, or a golden file changes.
Done instead:     `tools/guard` compares the branch with `main` using git blob ids. It also fails
                  when a test file is deleted or renamed. Three findings can be excused by an
                  owner approval recorded in `tools/guard/approvals.json` (golden changed, test
                  file deleted, suite got smaller); the entry names the date and the decision id
                  and counts only in the branch that adds it. A skipped test and an edited
                  migration can never be approved. Tests are counted from the source
                  (Vitest, Playwright, pgTAP plans, PHPUnit, Kotlin).
Why it is better: Without a recorded approval path, an owner-approved golden change could only
                  be merged by switching the guard off. Each approval used is printed in the CI
                  log and listed in the end-of-step report.
Future check:     security: the approval file is written by the agent, so the owner's "تمام" on
                  the report that lists it is the real control; branch protection would add a
                  second lock (see PROGRESS, blockers).
Verified by:      `tools/guard/evaluate.test.ts` (for example "fails when a test file is
                  deleted, even if another file gains tests"), `tools/guard/suites.test.ts`.
Rollback:         empty the approval list type in `tools/guard/approvals.ts`.

## D-6 — Signer skeleton: single front controller, PHP 8.4 for now            (2026-11-25, step 1)
Plan said:        Decide in spike 1: Slim 4 or a single front controller; PHP 8.5 is the
                  conservative branch, 8.4 acceptable.
Done instead:     A single front controller with framework-free handlers and no router library.
                  `composer.json` pins `~8.4.0` provisionally: 8.4 is on this machine and has
                  security support. The PHP branch is closed by the spike 1 decision, together
                  with the ZATCA library.
Why it is better: Three fixed routes need no dependency (SEC-12); handlers are plain classes, so
                  adding a router later changes one file.
Future check:     maintenance: PHP 8.4 security support ends 2028-12-31 (php.net); revisit in
                  spike 1.
Verified by:      `composer check` (4 tests); https://www.php.net/supported-versions.php
Rollback:         `composer require slim/slim` and route to the same handlers.

## D-7 — Local database image pinned to the one already on the machine            (2026-11-25, step 1)
Plan said:        Tests run against the local Supabase database (TST-5).
Done instead:     Supabase CLI 3.4.0 defaults to the image `supabase/postgres:17.12.0.002`
                  (about 1.6 GB). The owner's machine already holds `17.11.0.018` and has little
                  free disk, so the local stack is pinned to it through the untracked file
                  `supabase/.temp/postgres-version` (and `gotrue-version` v2.197.0). CI uses the
                  CLI default.
Why it is better: No large download on the owner's machine. Accepted risk: a patch-level
                  difference between local and CI Postgres 17; CI is the reference.
Future check:     maintenance: after `supabase link` the CLI takes the hosted project's version;
                  re-check this pin then.
Verified by:      `npm run db:test` locally (19 tests) and the `database` job in CI.
Rollback:         delete `supabase/.temp/postgres-version` and let the CLI pull its default.
Update 2026-11-25: `supabase link` rewrote the pin to the staging project's version (17.12.0.000);
                  it was set back to 17.11.0.018 on the owner's Mac. Staging itself runs 17.12.

## D-8 — Spike 3: the issue pattern, and node-postgres as the database client            (2026-11-25, step 1)
Plan said:        E4: one transaction locks the counter row, calls the signer, stores the document
                  and advances the counter; spike 3 measures holding the lock across the signer
                  call. DB-11: the issuing transaction sets a lock timeout and a statement timeout.
Done instead:     The plan's pattern is kept; the spike confirms it. Details fixed for Step 2:
                  (1) Database client: node-postgres `pg` 8.23.1 with `@types/pg` 8.23.1 (MIT,
                  actively maintained), parameterised queries only, through Supabase's
                  transaction pooler on the hosted projects.
                  (2) Limits are set inside the transaction with `set_config(..., true)`:
                  starting values lock_timeout 3 s, statement_timeout 5 s,
                  idle_in_transaction_session_timeout 10 s; signer HTTP timeout 5 s; the pool
                  wait gets its own limit.
                  (3) `lock_timeout` (SQLSTATE 55P03) and `statement_timeout` (57014) while
                  waiting for the counter are one retryable "busy" result that uses no number.
Why it is better: Correct under 50 concurrent confirmations with a slow, failing signer: no gap,
                  no duplicate, unbroken chain, counter equals document count, a failed issue
                  uses no number. Measured: a lone issue costs about 6 ms of database time;
                  with a 200 ms signer all 50 are issued, with 500 ms 21 of 50 are turned away
                  as busy after 5 s (table in `spikes/3-issue-concurrency/README.md`).
                  `pg` because Vercel's connection-pooling guide is written for it
                  (`attachDatabasePool`), and Supabase's connection guide warns that postgres.js
                  pipelines queries by default, which can misbehave in transaction mode.
Future check:     maintenance: `pg` is the long-standing default client; cost: none; security:
                  parameterised queries only (SEC-7); lock-in: the client sits behind the data
                  access layer; SoftPOS add-on: not affected (payments are stored before issuing).
                  Accepted risk: issuing is serial per store, one document per signer call.
                  Still to verify on staging: a transaction stays pinned through the transaction
                  pooler during the signer call. Carried to Step 3, where the real signer call
                  first runs against staging (the agent has no staging database password).
Verified by:      `spikes/3-issue-concurrency/issue-invoice.int.test.ts` (5 tests, for example
                  "gives 50 concurrent confirmations a gapless, duplicate-free, unbroken chain when
                  the slow signer fails for every fifth sale");
                  https://www.postgresql.org/docs/17/runtime-config-client.html (lock_timeout);
                  https://supabase.com/docs/guides/database/connecting-to-postgres;
                  https://vercel.com/kb/guide/connection-pooling-with-functions
Rollback:         reserve-then-finalise in two transactions would release the lock during signing
                  but leaves a gap when signing fails, which outcome O6 forbids; not recommended.

## D-9 — Accepted risk: no branch protection on `main`            (2026-11-25, step 1)
Plan said:        C4: the locks are the CI `guard` check and, where the GitHub plan allows it on a
                  private repository, branch protection on `main`.
Done instead:     No branch protection. GitHub answers "Upgrade to GitHub Pro" for branch
                  protection and rulesets on this private repository, and the owner decided on
                  2026-11-25 not to buy GitHub Pro. The lock is CI with `guard` plus the working
                  rule that only the agent merges, and only after the owner's "تمام" or "go".
Why it is better: Not better; an accepted risk, approved by the owner. Nothing technical stops a
                  direct push to `main`. What remains: CI runs on every push to `main` and its
                  `guard` job compares with the commit before the push, so a bad push turns red;
                  every merge is preceded by a full check run and an end-of-step report.
Future check:     security: revisit if a second person or tool gets push access, or before
                  production (Step 6); cost: GitHub Pro was about 4 USD a month at decision time.
Verified by:      GitHub API on 2026-11-25: `GET /repos/MB-1424/mini-cashier/rulesets` → 403
                  "Upgrade to GitHub Pro or make this repository public to enable this feature".
Rollback:         upgrade the account and protect `main` (require the CI jobs, no direct pushes).

## D-10 — Spike 4: the receipt is a bitmap, printed through Sunmi's printer library            (2026-11-25, step 1)
Plan said:        E1: the device draws one 384-px bitmap (Arabic text and QR) from server data;
                  Sunmi printer library behind `ReceiptPrinter`.
Done instead:     As planned, proven on the Sunmi V2 Pro (Android 7.1.2): Android's own text
                  layout draws Arabic correctly, `com.sunmi:printerlibrary` 1.0.24 prints the
                  bitmap, and the printer reported success. New dependencies (spike only until
                  Step 5): `com.sunmi:printerlibrary` 1.0.24 (vendor SDK), `com.google.zxing:core`
                  3.5.4 (Apache-2.0, QR encoding), JUnit 4.13.2 (tests).
                  Toolchain: Gradle 9.9.2 (wrapper checksum pinned), AGP 9.5.2 with built-in
                  Kotlin, JDK 17, `compileSdk` 36. Android Lint treats warnings as errors;
                  `GradleDependency`, `AndroidGradlePluginVersion` and `OldTargetApi` are off so
                  that an upstream release cannot turn CI red by itself (it did once: AGP 9.5.3
                  appeared during the spike, CI run 45651136676).
Why it is better: Confirms the plan. Two findings for Step 5: left-to-right values (dates,
                  numbers with separators, ids) must be embedded or Arabic text reorders them;
                  `java.util.Base64` does not exist on API 25, and the device does not need it.
Future check:     maintenance: the Sunmi library is the vendor's own; lock-in: it sits behind
                  `ReceiptPrinter`; SoftPOS add-on: not affected.
                  The owner scanned the printed QR and approved the print on 2026-11-25.
                  Open: print time is not measured yet. Step 5 shows the issue time as Riyadh
                  local time in a readable format (owner note).
Verified by:      `spikes/4-hello-receipt` (4 unit tests, for example "the QR drawn for the sample
                  payload reads back as the same text"); logcat `print result: Printed`;
                  https://developer.android.com/build/releases/gradle-plugin
Rollback:         not applicable.

## D-11 — Android: minSdk 25, and Roborazzi for the receipt golden image            (2026-11-25, step 1)
Plan said:        E7: decide `minSdk` in Step 1 (the V2 Pro is API 25; the later SoftPOS SDK needs
                  26 or higher). E9: choose the screenshot/golden tool in Step 1; Google's own
                  plugin is unmaintained and its replacement is experimental.
Done instead:     `minSdk` 25 for V1. Roborazzi (on Robolectric native graphics, JVM) for the
                  receipt-bitmap golden image and the few screen goldens.
Why it is better: minSdk 25 is the only value that runs on the shop's V2 Pro; AndroidX's
                  minimum is below it. The SoftPOS add-on will need a newer device anyway
                  (plan Part G: Sunmi V3), and raising `minSdk` then is a one-line change.
                  Roborazzi is the one actively released JVM tool (monthly releases) and can
                  capture a plain `Bitmap`, which is exactly what the receipt is. Google's
                  standalone screenshot plugin is documented as no longer maintained and its
                  successor is experimental; Paparazzi's stable line dates from 2024 and its
                  2.0 alphas need Java 21.
Future check:     Not yet proven here: that Robolectric's native graphics shapes Arabic like the
                  device does, and that Roborazzi works with AGP 9.5. Both are checked at the
                  start of Step 5 before any app code; the fallback is a golden test that runs
                  on the device. Robolectric's lowest simulated SDK is 24, so API 25 is covered.
Verified by:      documentation only, read on 2026-11-25:
                  https://developer.android.com/studio/preview/compose-screenshot-testing,
                  https://github.com/takahirom/roborazzi, https://github.com/cashapp/paparazzi,
                  https://github.com/robolectric/robolectric/releases
Rollback:         choose the on-device golden test instead; no app code depends on the tool yet.

## D-12 — Spike 1: ZATCA library khaledhajsalem/zatca-php, on PHP 8.4            (2026-11-25, step 1)
Plan said:        E1: default `sevaske/php-zatca-xml`, runner-up `khaledhajsalem/zatca-php`; choose in
                  spike 1 by signing golden invoices and credit notes with both and running them
                  through ZATCA's validator and developer portal.
Done instead:     `khaledhajsalem/zatca-php`, pinned to 1.2.1, used only through its lower-level
                  classes (`ZatcaInvoice::generateXml`, `InvoiceSigner::signInvoice`, the API
                  client); its `calculateTotals()` and `ZatcaManager` are never used.
                  PHP branch 8.4 (security support to the end of 2028), as already pinned.
                  The signer stays a single front controller (D-6).
Why it is better: With the chosen VAT rule (D-13), all 7 of its documents pass ZATCA's sandbox
                  compliance check with zero errors and zero warnings. `sevaske` 3.5.0 gets the
                  warning `invoiceTotal_QRCODE_INVALID` on every document that carries a payable
                  rounding amount: it has no input for that amount and its QR code holds the total
                  before rounding. Its 4.0.0 release candidate has the same gap. Outcome O14
                  needs zero warnings.
Future check:     maintenance: a small project (one maintainer, about 440 installs a month):
                  pinned exactly, upgraded only with the golden suite green, kept behind
                  `ZatcaProvider` with a paid API provider as fallback (plan E1);
                  security: `composer audit` clean on 2026-11-25; the package ships a public
                  sandbox test key under `vendor/`, which is never deployed with a real key;
                  amounts are PHP floats inside the library: the signer formats from integer
                  halalas and a test compares every printed amount with the input;
                  lock-in: low, the signer has three calls.
                  Accepted risk: ZATCA's SDK from zatca.gov.sa (`zatca-envoice-sdk-203`) is out
                  of date and rejects every document, including those the sandbox passes; the
                  sandbox is the reference until the newer SDK from the developer portal is in
                  CI (Step 3, owner downloads it).
Verified by:      `spikes/1-zatca-libraries/results/khaledhajsalem.tsv` and `sevaske.tsv`
                  (42 signed documents, 2026-11-25); ZATCA developer-portal sandbox
                  `/compliance/invoices`; https://www.php.net/supported-versions.php
Rollback:         implement the same three calls with another library or a paid API provider
                  behind `ZatcaProvider`; the golden documents decide.

## D-13 — Spike 2: the VAT rule            (2026-11-25, step 1; approved by the owner on 2026-11-25)
Plan said:        E3 (default): line net = round-half-up(line gross × 100 / 115); net total = sum
                  of line nets; VAT = round-half-up(net total × 15%); total = net + VAT; any
                  1–2 halala gap to the shelf total goes to the payable rounding amount.
Done instead:     The plan's rule, unchanged in its amounts, with two points fixed by the spike:
                  (1) each line also carries line VAT = round-half-up(line net × 15%) and
                  line amount with VAT = line net + line VAT;
                  (2) in the XML the item price is the line net for the line's quantity
                  (price base quantity = quantity), so quantity × price equals the line net.
                  The amount due is always the shelf total; the payable rounding amount is the
                  difference and may be positive or negative. Full text:
                  `spikes/2-vat-rule/README.md`.
Why it is better: All 7 documents (3 × 50.00, 13 × 100.00, ten lines, 1 × 1.00, 100 × 0.95,
                  Arabic names, a credit note) pass ZATCA's sandbox with zero errors and zero
                  warnings. Stating a rounded unit price instead draws the warning
                  `BR-KSA-EN16931-11`. Rounding one unit first and multiplying also passes, but
                  its gap grows with the quantity (45 halalas on 100 × 0.95).
Future check:     The owner approved the rule as written on 2026-11-25, so it is now fixed
                  (CLAUDE.md section 2, item 11). The shop's accountant signs the reference
                  figures in Step 2. Step 2 proves the bound of the
                  rounding amount with a property test. SoftPOS add-on: not affected.
Verified by:      `spikes/2-vat-rule/vat-rules.test.ts` (for example "gives net 130.43, VAT 19.56,
                  total 149.99 and a rounding of one halala");
                  `spikes/1-zatca-libraries/results/khaledhajsalem.tsv`, rule
                  `line-net-base-quantity`.
Rollback:         the rule changes only with the owner's approval and new golden files.

## D-14 — Temporary risk: hosted database connections are encrypted but not CA-verified            (2026-11-25, step 1)
Plan said:        Nothing specific; SEC rules require that no secret or data is exposed.
Done instead:     On staging and production the server connects to Postgres with TLS always on
                  (`ssl` in `apps/web/src/server/database/pool-config.ts`), but the server
                  certificate is not yet checked against Supabase's certificate authority
                  (`rejectUnauthorized: false`). Local connections use no TLS.
Why it is better: Not better than full verification; better than the default, which is no TLS at
                  all when the connection string carries no `sslmode`. Full verification needs
                  Supabase's CA certificate supplied through the environment and a test against
                  the hosted database, which could not be run in Step 1 (the agent has no
                  database password, by design).
Future check:     security: must be closed in Step 2 before any real data is stored: pass the
                  CA through a new env variable, set `rejectUnauthorized: true`, and switch on
                  "Enforce SSL" in the Supabase project. Until then staging holds no data.
Verified by:      `apps/web/src/server/database/pool-config.test.ts` ("always encrypts the staging
                  connection"); https://node-postgres.com/features/ssl
Rollback:         not applicable (a temporary state with a fixed end).
Update 2026-11-26 (step 2): closed in code. A hosted server now refuses to start without
                  `DATABASE_CA_CERT`, and connects with `ssl: { ca, rejectUnauthorized: true }`,
                  which checks the certificate chain and the host name. Checked by hand against
                  the staging pooler with a deliberately wrong password: with Supabase's root CA
                  the handshake passes and the server answers at the protocol level; without
                  the CA it fails with `SELF_SIGNED_CERT_IN_CHAIN`; by IP address it fails with
                  `ERR_TLS_CERT_ALTNAME_INVALID`. The pooler presents `*.pooler.supabase.com`,
                  signed by "Supabase Intermediate 2021 CA" under "Supabase Root 2021 CA".
                  Tests: "refuses to start staging without the database certificate authority
                  (D-14)", "encrypts the staging connection and checks the server certificate
                  against the given authority". A failed health check now logs the error code.
                  Active on staging once the owner has added the variable (RUNBOOK); the owner
                  then switches on "Enforce SSL on incoming connections".
Update 2026-11-28 (step 2): still waiting for the owner to add `DATABASE_CA_CERT` on Vercel
                  (RUNBOOK). The code side is done and tested.

## D-15 — Working assumptions about the shop (to confirm)            (2026-11-26, step 2)
Plan said:        Part G: before Step 1 the owner asks the shop about its ZATCA status, revenue,
                  Fatoora login, card provider, and the number of items, cashiers and devices.
Done instead:     The answers are not here yet. By the owner's instruction of 2026-11-26, Step 2
                  works on these assumptions, each to be confirmed with the shop:
                  (1) a small shop: fewer than 200 items, 1 to 2 cashiers, 1 to 2 devices;
                  (2) shelf prices include 15% VAT; the VAT rule is D-13 (approved and fixed);
                  (3) card payments stay "Level 0": the app only records that a sale was paid
                  by card, with the approval reference.
Why it is better: Not a departure; it lets Step 2 proceed. Nothing in the design depends on the
                  exact numbers: lists are paginated and limits are configuration.
Future check:     If an answer differs (for example prices without VAT, or many more items),
                  stop and review the affected rules with the owner before building further.
Verified by:      the owner's message of 2026-11-26.
Rollback:         not applicable.

## D-16 — The money package: amounts as branded bigint, refund allocation, test tools            (2026-11-26, step 2)
Plan said:        MON-10: decide in Step 2 whether an amount in memory is a branded safe-integer
                  `number` or a `bigint`. MON-8: one `allocate` function for any split.
                  E9: property-based tests and mutation testing on `packages/money`.
                  D-13 left the rule for a partial refund to Step 2.
Done instead:     (1) An amount in memory is a branded `bigint` (`Halalas`; `SignedHalalas` only
                  for the payable rounding amount). It crosses JSON as an integer number through
                  two functions that refuse anything that is not a safe whole number.
                  (2) Refunds: the customer gets back the shelf price of the returned units; the
                  net of a refunded line is its share of the invoiced line net, allocated by
                  units with earlier refunds first, so that the refunded nets of a line always
                  add up to exactly the invoiced net. VAT, total and rounding of the credit note
                  then follow D-13. This is on the accountant's page for his approval.
                  (3) `maxRoundingFor`: the largest rounding the rule can produce for a number of
                  lines (one halala for one line, six for ten); the database will reject more.
                  (4) New development dependencies: `fast-check` 4.11.0 (MIT, property tests),
                  `@vitest/coverage-v8` 5.1.2 (MIT, coverage), `@stryker-mutator/core` and
                  `@stryker-mutator/vitest-runner` 10.1.1 (Apache-2.0, mutation tests). All
                  actively maintained; none ships to production.
Why it is better: TypeScript refuses to mix `bigint` with `number`, so a float cannot reach an
                  amount by accident (outcome O2), and there is no precision limit to think
                  about. The refund rule means partial refunds can never return more net than
                  was invoiced (outcome O10).
Future check:     maintenance: the package has no dependency at run time; lock-in: none.
                  The reference figures are final only when the shop's accountant has signed them.
Verified by:      `npm run test:money-coverage`: 100% statements, branches, functions and lines;
                  `npm run test:mutation`: 144 of 144 mutants killed (score 100);
                  property tests with the recorded seed 20261126; golden files under
                  `tests/golden/`, calculated independently.
Rollback:         amounts could become branded numbers by changing the three brand files and the
                  JSON functions; the rule and the golden files would not change.

## D-17 — Step 2 API: authentication, PINs and the scope of the owner routes            (2026-11-28, step 2)
Plan said:        E6: cashier code + PIN checked on the server, lock after 5 failures, short session;
                  SEC-2: Argon2id with a pepper, library benchmarked; SEC-3: decide PIN length and
                  trivial-PIN rejection with the owner in Step 2; API-5/API-6: every state-changing
                  POST carries an Idempotency-Key and a completed key replays its response;
                  Step 2 Build: "items and users API".
Done instead:     (1) Argon2id from Node's own `node:crypto` (Node 24.7+, "Stable" crypto module):
                  m = 19456 KiB, t = 2, p = 1, 16-byte salt, 32-byte tag, pepper `PIN_PEPPER`,
                  PHC string. No dependency. About 25 ms per check on the owner's Mac.
                  (2) PINs are 4 to 8 digits and user codes 3 to 8 digits (assumption, to confirm
                  with the owner). Trivial-PIN rejection belongs where a PIN is set, the owner
                  panel (Step 4); the bench makes only non-trivial PINs.
                  (3) Enrolment and sign-in require an Idempotency-Key like every POST, but a
                  completed key cannot replay its answer: the answer holds a token that is shown
                  once and never stored (SEC-4). A repeated enrolment fails (the code is used);
                  a repeated sign-in simply signs in again.
                  (4) Every failed sign-in looks the same and takes as long as a wrong PIN
                  (ERR-8): an unknown user is checked against an unmatchable hash.
                  (5) Device token in `X-Device-Token`, cashier session in `Authorization:
                  Bearer`, both 32 random bytes; sessions last 12 hours.
                  (6) "Items and users API" in Step 2 means what the handheld calls: the item list
                  and cashier sign-in/sign-out. The owner's management (items, prices, users, PIN
                  reset, devices, refunds) is built now as database functions and, for refunds, a
                  tested feature function; its routes come with owner sign-in in Step 4 (plan E6:
                  Supabase Auth with a second factor), because a route without owner
                  authentication must not exist.
                  (7) Rate limiting (SEC-6) is not built yet; the per-user lockout and the
                  single-use, expiring enrolment codes are the protection until Step 6.
Why it is better: No native dependency to build or audit for hashing; the behaviour of every
                  failure is tested (devices-and-sessions.int.test.ts).
Future check:     security: confirm PIN length with the owner; add rate limiting in Step 6;
                  re-benchmark Argon2 on Vercel before go-live (SEC-2).
Verified by:      https://nodejs.org/docs/latest-v24.x/api/crypto.html (crypto.argon2);
                  tests "locks the cashier on the fifth wrong PIN, even against five attempts at
                  once", "answers a wrong PIN and an unknown user exactly alike (ERR-8)".
Rollback:         swap `auth/pin-hash.ts` for a library behind the same two functions.

## D-18 — The API contract is Zod; OpenAPI is generated from it            (2026-11-28, step 2)
Plan said:        API-8: the OpenAPI document in `packages/contracts` is the single source;
                  TypeScript and Kotlin types are generated from it.
Done instead:     The Zod schemas in `packages/contracts/src/schemas.ts` are the single source.
                  The server parses requests with them and the API tests parse every response
                  with them. `openapi.json` is generated from them with Zod's own
                  `z.toJSONSchema` (`npm run contracts`); a test fails if the file is stale.
                  Kotlin types are generated from `openapi.json` in Step 5.
Why it is better: One schema both validates at run time and documents; no hand-written YAML
                  to drift, and no extra dependency (Zod 4 has JSON Schema output built in).
Future check:     maintenance: Step 5 picks the Kotlin generator; API-9 (additive changes only)
                  is reviewed on the schema diff.
Verified by:      `packages/contracts/src/openapi.test.ts`; https://zod.dev/json-schema
Rollback:         keep `openapi.json` as the hand-edited source and drop the generator.

## D-19 — Step 2 database design            (2026-11-28, step 2)
Plan said:        E4, DB-7 to DB-13, DB-16, API-5; D-8 (spike 3).
Done instead:     (1) One login role `app_server` with least privilege: no DELETE or TRUNCATE
                  anywhere, no UPDATE on issued or audit rows, owns nothing, row level security
                  with a policy for it only. Every function is `security invoker`.
                  (2) Issuing is two functions in one transaction, `begin_issue` (locks the
                  counter, then the sale, then the payment) and `finish_issue`, with the signer
                  called between them (plan E4). Credit notes follow the same pattern.
                  (3) Idempotency: the key table plus a transaction advisory lock per key; the
                  confirmation's key is the payment's intent id (plan E8).
                  (4) Commit-time checks (constraint triggers): totals = lines, paid = approved
                  payment = invoice, credit-note units contiguous, counter and hash chain.
                  (5) Business failures raise SQLSTATE MC020–MC039, translated in one function
                  (ERR-4); MC001–MC019 are bugs.
                  (6) Local runs and tests connect as `app_server` through the connection option
                  `-c role=app_server` (`grant app_server to postgres with set true`), so they
                  have exactly the server's privileges.
                  (7) A per-schema `alter default privileges ... revoke` has no effect on PUBLIC
                  in PostgreSQL; every migration that creates functions revokes explicitly. The
                  catalogue test caught this.
                  (8) `attachDatabasePool` from `@vercel/functions` 3.11.3 (Apache-2.0, Vercel's
                  own package) closes idle connections before Vercel suspends an instance.
Why it is better: The rules hold whatever the TypeScript does; every one is tested by name
                  (`tools/checks/database-coverage.ts` fails if a constraint or trigger has no
                  named test).
Future check:     staging needs `app_server`'s password and a `DATABASE_URL` for that role
                  (RUNBOOK); production gets the same in Step 6.
Verified by:      pgTAP 265 tests; API integration tests as `app_server`;
                  https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html;
                  https://vercel.com/kb/guide/connection-pooling-with-functions
Rollback:         not applicable.

## D-20 — Owner answers at the Step 2 approval; DATABASE_URL builder            (2026-11-28, step 2)
Plan said:        SEC-3: decide PIN length with the owner in Step 2; D-17 asked the owner to
                  confirm the PIN length and that the owner routes come in Step 4.
Done instead:     (1) The owner approved PINs of 4 to 8 digits (D-17 item 2 is no longer an
                  assumption) and the owner routes for items, users, devices and refunds in
                  Step 4 with the owner sign-in (D-17 item 6).
                  (2) Lesson from the staging setup: a password with special characters broke
                  the hand-built `DATABASE_URL`, and pasting into a terminal prompt failed.
                  New script `npm run database-url` (`tools/database-url/`): reads the password
                  from the macOS clipboard, percent-encodes it into the Transaction pooler string
                  (which must still hold `[YOUR-PASSWORD]`, so no secret reaches the shell
                  history), connects with verified TLS as the server does, checks the role is
                  `app_server`, and only then copies the URL. It prints no secret. `pg` and
                  `@types/pg` 8.23.1 are now declared at the root too, where the tools and
                  spike 3 import them (same versions as `apps/web`).
                  (3) The owner checked on the Preview deployment of 348ebbc: `/api/health`
                  database ok as `app_server` with `DATABASE_CA_CERT`, still ok with "Enforce SSL
                  on incoming connections" on (D-14 is closed on staging); the bench sale
                  3 × 50.00 gave 15000 / 13043 / 1956 / 1 / 15000; a double confirm gave two
                  identical 201 answers with invoice number 2; paying a cancelled sale gave
                  SALE_NOT_OPEN.
Why it is better: The URL is built and proven by a connection before it is pasted anywhere.
Future check:     security: no test yet proves that `/bench` answers 404 on the production
                  deployment; it goes in the first entry of Step 3 (owner request). The
                  accountant has not signed the reference figures; they stay "not final".
Verified by:      tests in `tools/database-url/build-url.test.ts`; a run against the staging
                  pooler with a wrong certificate and a dummy password answered
                  SELF_SIGNED_CERT_IN_CHAIN and printed nothing secret.
Rollback:         remove the script; the RUNBOOK steps by hand still apply.
