# Progress log

Append-only. Newest entry first. One entry per work session and one per status change.
Do not rewrite or delete an old entry; correct it with a new one.
The current status lives in the root `CLAUDE.md`, sections 3 and 4. Update both together with this log.
Decisions go in `docs/DECISIONS.md`; here, cite only their ids.

## Entry format

```
## <YYYY-MM-DD> — Step <N> — <in progress | awaiting approval | merged | blocked>
Branch:    step-N-short-name
Plan:      <first entry of a step only: the short plan, 3–8 lines>
Done:      <what was built or fixed, 1–5 bullets>
Evidence:  <each check command run, and its result: passed / failed counts>
Outcomes:  <outcome ids touched, each with its proving test name>
Decisions: <D-ids, or "none">
Owner:     <approval received ("تمام" / "go") with date, or what the owner must do>
Next:      <the next action>
Blockers:  <or "none">
```

## Log

## 2026-11-28 — Step 2 — merged
Branch:    step-2-money-core (deleted after the merge)
Done:      - The owner checked the Preview deployment of 348ebbc: `/api/health` status ok,
             environment staging, database ok as `app_server` with `DATABASE_CA_CERT`, still ok
             with "Enforce SSL on incoming connections" on; bench sale 3 × 50.00 gave 15000 /
             13043 / 1956 / 1 / 15000; a double confirm gave two identical 201 answers (invoice
             number 2); paying a cancelled sale gave SALE_NOT_OPEN.
           - Owner answers recorded (D-20): PINs of 4 to 8 digits; owner routes in Step 4.
           - Owner's lesson: `npm run database-url` builds `DATABASE_URL` from the clipboard with
             the password percent-encoded, tests the connection, copies it, prints no secret
             (RUNBOOK "Building DATABASE_URL", D-20).
           - Every check re-run on the latest branch state; status set to `merged`; merged into
             `main` with a merge commit.
Evidence:  in the report to the owner (the full `npm run check` on the branch and the CI runs).
           The CI run on `main` after the merge is recorded in the first entry of Step 3
           (no commit goes directly to `main`).
Outcomes:  O1 to O13 proven (see `docs/OUTCOMES.md`); O12 device side in Step 5; O14, O15 in Step 3.
Decisions: D-20. Step 2 decisions: D-14 (closed on staging), D-15 to D-20.
Owner:     Approved with "تمام" on 2026-11-28. Brings the shop answers; the accountant signs the
           reference figures (not final until then).
Next:      Step 3 is not started. It starts only when the owner says so, from the latest `main`.
Carried:   to Step 3 (first entry): CI run of the Step 2 merge on `main`; a test that `/bench`
           answers 404 on production (the gate is `isBenchEnabled`: off when APP_ENV is
           production or BENCH_SETUP_TOKEN is not set); the newer ZATCA SDK in CI (D-12); pooler
           check during the signer call (D-8). To Step 4: owner routes, trivial-PIN rejection
           (D-17). To Step 6: rate limiting (SEC-6), Argon2 benchmark on Vercel (SEC-2).
Blockers:  none.

## 2026-11-28 — Step 2 — awaiting approval
Branch:    step-2-money-core
Done:      - Database: role `app_server`, tables with 110 named constraints, immutability of issued
             rows, commit-time checks (totals, paid = payment = invoice, refunds, counter and
             hash chain), one write function per operation with its audit row (D-19).
           - API `/api/v1` for the handheld: enrol, sign in and out, items, create, read, confirm
             (pay and issue under the counter lock) and cancel a sale; one route wrapper, error
             catalogue in Arabic, logger with redaction; owner management as database and
             feature functions, routes in Step 4 (D-17). Contract in Zod, OpenAPI generated (D-18).
           - Staging test bench `/bench` (staging and local only).
           - Staging database: all migrations up to 20261128092000 applied.
           - Guardrails added: every database constraint and trigger is named in a test; the
             catalogue test caught functions left executable by PUBLIC (fixed); the role test
             caught six unindexed foreign keys (fixed).
           - `docs/OUTCOMES.md`: O1 to O13 mapped to named passing tests.
Evidence:  in the report to the owner (the full `npm run check` and the CI run of the last commit).
Outcomes:  O1 to O13 proven (see `docs/OUTCOMES.md`); O12 device side in Step 5.
Decisions: D-15 shop assumptions; D-16 money package; D-17 API and authentication; D-18 contract;
           D-19 database design; D-14 closed in code, waiting for the owner's settings.
Owner:     (1) staging settings in RUNBOOK "Staging settings for Step 2" (app_server password,
           DATABASE_URL, PIN_PEPPER, DATABASE_CA_CERT, BENCH_SETUP_TOKEN, Enforce SSL);
           (2) try sell, double-submit and cancel on the bench; (3) take
           `docs/accountant/reference-figures-ar.html` to the shop's accountant;
           (4) answer: PIN length (D-17), owner routes in Step 4 (D-17); (5) shop answers.
Next:      Wait for "تمام". No merge before.
Blockers:  none for the review; the owner's staging settings for the bench.

## 2026-11-26 — Step 2 — in progress (end of first session)
Branch:    step-2-money-core
Done:      - Plan item 1, complete: `packages/money` (branded bigint amounts, one rounding function,
             VAT rule D-13, refund allocation, rounding bound), golden baskets and refunds under
             `tests/golden/` (calculated independently), the accountant's page
             `docs/accountant/reference-figures-ar.html` (generated from the golden files).
           - Guardrails: lint ban on amount arithmetic outside the package; purity check; coverage
             and mutation thresholds in `npm run check` and in CI.
           - Plan item 2, started: the SQL money formulas (`app.divide_half_up`, `net_of_gross`,
             `vat_of_net`, `max_rounding_for`, `allocated_slice`) with pgTAP tests, and a
             cross-check that sends 2011 sampled amounts through SQL and TypeScript (MON-5).
           - Plan item 5, D-14: closed in code and verified against the staging pooler; a hosted
             server now needs `DATABASE_CA_CERT`. The logger with redaction (ERR-5, ERR-6).
           - The guard check rejected an edit of `tests/golden/README.md` (a file already on
             `main`); the file was restored and the text moved to `docs/accountant/README.md`.
Evidence:  `JAVA_HOME=/opt/homebrew/opt/openjdk@17 npm run check` (all passed, 0 failed): guard passed;
           format passed; lint 0 problems; typecheck passed; repository checks passed (205 files);
           unit 307 passed; money coverage 100% (statements, branches, functions, lines);
           mutation score 100 (144 of 144 killed); pgTAP 39 passed; integration 13 passed;
           end-to-end 3 passed; signer 4 passed; android 4 passed.
           CI on 5a4e3ac: seven jobs green. CI for the last commit: in the report to the owner.
Outcomes:  none mapped yet. O2 and O3 are prepared by the money package and the SQL formulas;
           they are marked proven when the tables exist.
Decisions: D-15 shop assumptions; D-16 money package (bigint, refund rule, test tools);
           D-14 updated (closed in code).
Owner:     Needed: (1) take `docs/accountant/reference-figures-ar.html` to the shop's accountant
           for signature; (2) add `DATABASE_CA_CERT` in Vercel (RUNBOOK, "Database certificate
           authority"), then switch on "Enforce SSL" in Supabase. Until (2) is done the preview
           of this branch does not start, by design.
Next:      Plan items 2 to 4: tables, constraints, the server role, immutability triggers, write
           functions with audit rows, then the API.
Blockers:  none for continuing; the two owner items above before the end of the step.

## 2026-11-26 — Step 2 — in progress
Branch:    step-2-money-core
Plan:      0. Carried from Step 1: the merge commit 68b6d6c on `main` passed CI run 45665062992
              (seven jobs green, 2026-11-25); the main deployment answered `/api/health` with
              status ok, database ok and that commit id.
           1. `packages/money`: integer halalas as branded `bigint`, one rounding function, the VAT
              rule D-13, refund allocation; unit, property and mutation tests (100% branch
              coverage, mutation score 85 or more); golden baskets under `tests/golden/` and an
              Arabic page of reference figures for the shop's accountant.
           2. Database: tables with named constraints, row level security, a least-privilege
              server role, immutability triggers, the per-store counter and hash chain, deferred
              total checks that use the same integer formula as TypeScript, an audit row in every
              write function; pgTAP for each constraint, trigger and role.
           3. Write functions, one per operation: create sale, record payment, issue (signer
              faked behind `ZatcaProvider`), cancel, credit note; idempotency keys stored with
              the sale.
           4. API under `/api/v1`: one route wrapper (auth declaration and strict schema), error
              catalogue and problem responses, logger with redaction, device enrolment, cashier
              sign-in (Argon2id, lockout), sessions, items and users, sale flow; OpenAPI contract
              in `packages/contracts` with generated types.
           5. A bare staging "test bench" page; close D-14 (CA-verified database TLS).
           6. `docs/OUTCOMES.md`: O1 to O13 each mapped to a named passing test; self-review;
              end-of-step report; stop.
Done:      - Branch created from `main` at 68b6d6c; status set to in progress.
Evidence:  none yet for this step.
Outcomes:  none yet.
Decisions: D-15 (working assumptions about the shop, to confirm).
Owner:     Shop answers are still open; the step works on the assumptions in D-15. The owner
           will be asked for one action to close D-14 and to take the reference figures to the
           shop's accountant.
Next:      `packages/money` and the golden baskets.
Blockers:  none.

## 2026-11-25 — Step 1 — merged
Branch:    step-1-guardrails (deleted after the merge)
Done:      - The owner checked the Vercel preview of 3e6a8b9: `/api/health` returned status ok,
             environment staging, database ok.
           - Every check re-run on the latest branch state before the merge.
           - Status set to `merged`; branch merged into `main` with a merge commit.
Evidence:  `JAVA_HOME=/opt/homebrew/opt/openjdk@17 npm run check` on the branch (all passed, 0 failed):
           guard passed; format passed; lint 0 problems; typecheck passed; repository checks passed
           (162 files); unit 168 passed; pgTAP 19 passed; integration 8 passed; end-to-end 3 passed;
           signer 4 passed; android 4 passed. CI on the branch: run 45663010504, seven jobs green.
           The CI run on `main` after the merge is reported to the owner and recorded in the first
           entry of Step 2 (no commit goes directly to `main`).
Outcomes:  none proven yet (all pending, see `docs/OUTCOMES.md`).
Decisions: none new. Step 1 decisions: D-1 to D-14.
Owner:     Approved with "تمام" on 2026-11-25. Brings the shop answers (plan Part G) before Step 2.
Next:      Step 2 is not started. It starts only when the owner says so, from the latest `main`,
           on a branch named `step-2-...`.
Carried:   to Step 2: CA-verified database TLS (D-14), rounding bound property test (D-13),
           `attachDatabasePool` on Vercel (D-8), accountant signs the reference figures;
           to Step 3: the newer ZATCA SDK in CI (D-12), pooler check during the signer call (D-8);
           to Step 5: Roborazzi proof (D-11), print time, Riyadh local time on the receipt.
Blockers:  none.

## 2026-11-25 — Step 1 — awaiting approval (after the owner's rejection of the first report)
Branch:    step-1-guardrails
Done:      - Owner's finding: the Vercel preview build of 6c4993b failed ("install typescript")
             while CI was green. The first report said the deploy was not verified by the agent;
             the step was not complete.
           - Root cause, reproduced from a clean clone ("added 48 packages", same error): with
             Root Directory `apps/web` Vercel runs `npm install` inside the workspace, which
             installs only what `apps/web/package.json` declares. `typescript`, `@types/node`
             and `vitest` (the build type-checks the test files) were declared only at the root.
             CI installed from the root, so it never saw the gap.
           - Failing check first: CI job `host-build` (clean checkout, `npm install` and
             `npm run build` inside `apps/web`, no cache, no environment variable) failed on
             1021f8d with the same message (run 45662124401).
           - Fix: the three packages are declared in `apps/web/package.json` at the same exact
             versions (1ab9158). No Vercel project setting needs to change.
           - Owner decisions recorded: VAT rule D-13 approved as written; on the production
             database the agent never confirms a migration itself (RUNBOOK).
Evidence:  clean clone, inside `apps/web`: `CI=1 npm install` then `CI=1 npm run build` passed;
           `JAVA_HOME=/opt/homebrew/opt/openjdk@17 npm run check` and the CI run for the final
           commit: results in the report to the owner.
Outcomes:  none touched.
Decisions: D-13 approved by the owner (2026-11-25). No new decision.
Owner:     Checks the Vercel preview of the final commit and `/api/health`, then "تمام" or a report.
Next:      Wait for the owner. No merge before "تمام".
Blockers:  none.

## 2026-11-25 — Step 1 — awaiting approval
Branch:    step-1-guardrails
Done:      - Spike 4 closed: the owner scanned the printed QR and approved the print (D-10).
           - Spikes 1 and 2 closed: 42 signed documents checked with ZATCA's SDK and its developer
             sandbox; library `khaledhajsalem/zatca-php` (D-12); the plan's VAT rule passes with
             zero errors and zero warnings (D-13, owner approval pending).
           - Staging: migration `20261125120000_create_app_schema` applied to
             `mini-cashier-staging`; hosted database connections are encrypted (D-14); Node 24
             pinned for the Vercel build.
           - Docs: runbook, architecture, Android and signer notes, changelog.
Evidence:  `JAVA_HOME=/opt/homebrew/opt/openjdk@17 npm run check` (all passed, 0 failed): guard passed
           (tests now: Vitest 90 declarations, Playwright 3, pgTAP 19, PHPUnit 4, Android 4);
           format passed; lint 0 problems; typecheck passed; repository checks passed (162 files);
           unit 168 passed; pgTAP 19 passed; integration 8 passed; end-to-end 3 passed;
           signer 4 passed, PHPStan 0 errors, audit clean; android 4 passed, lint clean, APK built.
           ZATCA sandbox: `spikes/1-zatca-libraries/results/khaledhajsalem.tsv`, 7 of 7 PASS for
           the chosen rule. `npx supabase migration list --remote`: local and remote both at
           20261125120000. CI run for the final commit: named in the end-of-step report.
           Earlier proofs: CI red on a failing test (run 45621707175); guard rejects a deleted
           test (first session entry).
Outcomes:  none proven yet (all pending, see `docs/OUTCOMES.md`); Step 1 builds the guardrails.
Decisions: D-12 ZATCA library and PHP 8.4; D-13 VAT rule (owner approval pending);
           D-14 temporary risk, hosted database TLS without CA check until Step 2.
           Earlier in this step: D-1 to D-11.
Owner:     Acceptance checklist and the merge question are in the end-of-step report.
           Open owner items: approve the VAT rule (D-13); confirm the Vercel preview answers at
           `/api/health`; shop answers (plan Part G); tell the shop it keeps its own compliant
           system until this one passes simulation (plan Part G, during Step 1).
Next:      Wait for "تمام" or "go". Then re-run every check, record the merge, merge into `main`,
           confirm `main` is green, delete the branch. Do not start Step 2 before that.
Carried:   to Step 2: CA-verified database TLS (D-14), rounding bound property test (D-13),
           `attachDatabasePool` on Vercel (D-8); to Step 3: the newer ZATCA SDK in CI (D-12),
           pooler check during the signer call (D-8); to Step 5: Roborazzi proof (D-11), print time.
Blockers:  none for the merge decision.

## 2026-11-25 — Step 1 — in progress (end of second session)
Branch:    step-1-guardrails
Done:      - D-9: no branch protection on `main`, accepted by the owner (guard and CI are the lock).
           - Spike 4: Android toolchain installed (platform 36, build-tools 36.0.0; no emulator, no
             system image); `spikes/4-hello-receipt` builds, passes 4 unit tests and Android Lint, and
             printed the sample receipt on the Sunmi V2 Pro (printer reported success). D-10, D-11.
           - CI: `android` job added (6 jobs, all green on run for commit 0d81d03).
           - `/api/health` now reports whether the database answers (503 when it does not).
           - Spike 1 groundwork: both ZATCA libraries installed and sign offline on PHP 8.4;
             comparison so far in `spikes/1-zatca-libraries/README.md`.
Evidence:  `JAVA_HOME=/opt/homebrew/opt/openjdk@17 npm run check` (all passed, 0 failed): guard
           passed; format passed; lint 0 problems; typecheck passed; repository checks passed;
           unit 112 passed; pgTAP 19 passed; integration 8 passed; end-to-end 3 passed; signer 4
           passed; android 4 passed, lint clean, debug APK built. CI run for the last commit of
           the session is named in the report to the owner.
Outcomes:  none proven yet (all pending, see `docs/OUTCOMES.md`).
Decisions: D-9 accepted risk (no branch protection); D-10 spike 4 result; D-11 minSdk 25 and Roborazzi.
Owner:     Needed: (1) scan the printed QR; (2) ZATCA SDK: the official page requires accepting its
           terms: the owner downloads it into `spikes/1-zatca-libraries/sdk/`, or tells the agent
           to accept on his behalf; (3) a yes for calling ZATCA's sandbox (developer portal) API
           with sample data; (4) Supabase staging link and Vercel project; (5) shop answers (later).
Next:      Spikes 1 and 2 with the validator (golden set through both libraries, VAT rule on the
           awkward baskets), staging database and deploy, pooler check from D-8, end-of-step report.
Blockers:  Items 1 to 4 above.

## 2026-11-25 — Step 1 — in progress (end of first session)
Branch:    step-1-guardrails
Done:      - Skeleton (plan E2), docs skeleton, `.env.example`, command tables in CLAUDE.md files.
           - Checks with one real test per tool: TypeScript strict, ESLint (zero warnings), Vitest,
             pgTAP on local Supabase, Playwright, PHP `composer check`, repository checks, `guard`.
           - CI on GitHub Actions (guard, web, database, e2e, signer). Proofs: run 45621707175 turned
             red on a deliberately failing test (removed in the next commit); `guard` rejected a
             deleted test file locally (`npm run guard -- --base HEAD`: test-file-deleted and
             test-count-dropped, exit code 1). On CI the guard compares with `main`, which has no
             tests until this step is merged, so the CI proof of the deleted-test case is the unit
             test "fails when a test file is deleted, even if another file gains tests".
           - Spike 3 done: the plan's issue pattern holds under 50 concurrent confirmations (D-8).
Evidence:  `npm run check` (all passed, 0 failed): guard passed; format passed; lint 0 problems;
           typecheck passed; repository checks passed (96 files); unit 112 passed; pgTAP 19 passed;
           integration 5 passed; end-to-end 3 passed; signer 4 passed, PHPStan 0 errors, audit clean.
           CI: run 45621210088 green (first full run); the run for the last commit of this session
           is named in the report to the owner.
Outcomes:  none proven yet (all pending, see `docs/OUTCOMES.md`); guardrail tests for O2 and O13 listed there.
Decisions: D-1 versions; D-2 TypeScript 6.0; D-3 npm workspaces; D-4 lint limits, no inline disables;
           D-5 guard and owner approvals; D-6 signer front controller, PHP 8.4 provisional;
           D-7 local database image pin; D-8 spike 3 issue pattern and node-postgres.
Owner:     Needed: (1) shop answers (plan Part G); (2) branch protection choice: GitHub Pro, or CI
           guard only as an accepted risk; (3) go-ahead for the Android toolchain download
           (about 1.5–2 GB; free disk is about 8.7 GB); (4) go-ahead to download ZATCA's SDK
           (validator) for spikes 1 and 2; (5) Supabase staging and Vercel linking.
Next:      Spikes 1 and 2 (ZATCA libraries and VAT rule through the validator), spike 4 (hello
           receipt APK and the Android CI job), staging database and deploy with a database check
           in `/api/health`, verify the transaction pooler behaviour on staging (D-8).
Blockers:  Owner answers above. Branch protection is not available on the free plan for a private repository.

## 2026-11-25 — Step 1 — in progress
Branch:    step-1-guardrails
Plan:      1. Skeleton (plan E2): workspaces, `apps/web` (Next.js, `/api/health`), `packages/money`, `packages/contracts`,
              `supabase/`, `tests/golden/`, `spikes/`, docs skeleton (DECISIONS, OUTCOMES, ARCHITECTURE, RUNBOOK,
              TEST_STRATEGY, CHANGELOG), `.env.example`. Verify current stable versions and record them as D-1.
           2. Checks, one real passing test per tool: type-check, ESLint (strict, zero warnings), Vitest, pgTAP on local
              Supabase, Playwright, PHP (`composer check`), Android (Gradle), the small custom checks named in
              CODING_STANDARDS, and `guard`. Fill in the Commands sections (root and per-folder CLAUDE.md).
           3. CI on GitHub Actions with every check plus `guard`; prove that a deliberately failing test turns it red
              and that `guard` blocks a deleted test. Branch protection: not available on this plan (see Blockers).
           4. Staging: link the Supabase staging project, deploy to Vercel, `/api/health` reachable.
           5. Spikes, each closed by a DECISIONS entry: (1) both PHP ZATCA libraries through the validator, choose one;
              (2) awkward baskets through the validator, fix the VAT rule (owner approves); (3) 50 concurrent
              confirmations with a slow, failing fake signer, fix the issue pattern; (4) "hello receipt" APK on the
              Sunmi V2 Pro, Arabic text plus QR.
           6. Self-review against CLAUDE.md sections 2 and 6, update docs, end-of-step report, stop.
Done:      - Read CLAUDE.md, the plan, CODING_STANDARDS and both per-folder CLAUDE.md files.
           - Checked the machine: Node 24.22, npm 11.19, pnpm 10.17, Docker 29.9 (Supabase images already present,
             Postgres 17.11), PHP 8.4.27, Composer 2.10, OpenJDK 17 (not on PATH), adb sees V222205B03254
             (V2_PRO, Android 7.1.2, API 25, armeabi-v7a). No Android platform or build-tools installed yet.
           - Created the branch and set the status to in progress.
Evidence:  none yet (no checks exist)
Outcomes:  none touched
Decisions: none yet
Owner:     Answers needed: the "Before Step 1" shop questions (plan Part G); GitHub branch protection choice;
           go-ahead for the Android toolchain download (above 1 GB); Supabase and Vercel linking when reached.
Next:      Build the skeleton and the checks (items 1–3), which need nothing from the owner.
Blockers:  Branch protection and rulesets return "Upgrade to GitHub Pro" for this private repository on the free plan.
