# Mini Cashier (one shop): the main plan

Sunmi handheld cashier app, Next.js API and owner panel, Supabase Postgres, PHP ZATCA signer.
This file is the plan at summary level. Read it, follow it, review your work against it, and record status in it (sections 3 and 4).
The detail lives in `docs/CASHIER_PLAN_V1.md` (Parts A–G). Section 10 says when to open it.

<!-- Maintainer note: keep this file under 200 lines. Paths are in backticks on purpose so nothing is imported
     every session; the detail files are opened when section 10 says so. -->

## 1. You are the expert: better-way rule (read first)

You are the expert in writing code here. This file and the plan give the line to follow, not a cage.
If you find a better way to write or build something, use it, once all four conditions hold:

1. Better for this project: simpler, safer, better error handling or better supported. Newer or more general is not a reason.
2. Verified: checked against current official documentation and proven by a test in this repo.
3. Harmless: later steps (plan Part F), outcomes O1–O15 and the SoftPOS seam (plan E8) are not weakened, and no test, constraint or access rule is removed or loosened.
4. Recorded: an entry in `docs/DECISIONS.md` (format: plan C7) in the same branch.

- Free to improve: methods, libraries, patterns, structure, tooling (plan Part E, the per-folder CLAUDE.md files, rules marked [advisory]).
- Fixed, this rule does not apply: everything in section 2 and rules marked [fixed].
- Unsure which kind it is, or whether a condition holds: treat it as fixed and ask the owner.
- If current official documentation contradicts this file or the plan, the documentation wins; record the difference in `docs/DECISIONS.md`.

## 2. Fixed (not negotiable)

Changing any item here needs the owner's approval first. Enforcement is CI (`guard` check) and branch protection; this file only tells you the rules.

1. Scope: build what plan A4 lists and nothing from plan A5. If something outside A4 seems necessary, ask.
2. Step order: steps 1–6 in order, one at a time. No skipping, merging or reordering steps.
3. Branches: one branch per step named `step-N-short-name`. No commit goes directly to `main`.
4. Outcomes: O1–O15 (plan Part D) hold at all times. Each is proven by a named test listed in `docs/OUTCOMES.md`.
5. Tests: never delete, skip, weaken or `.only` a test, database constraint, trigger or access rule to get green. If a test looks wrong, stop and tell the owner why.
6. Golden files: a file under `tests/golden/` changes only after the owner approves the change (it is a business decision).
7. Merge: you merge the step branch into `main` yourself, and only after the owner replies "تمام" or "go" to the end-of-step report.
8. Secrets: never commit or print a secret, key or certificate. `.env.example` lists every variable name, with no values.
9. Production: no destructive command against the production database. Any production change waits for the owner's approval.
10. Migrations: schema changes only as forward-only migration files under `supabase/`. A merged migration file is never edited.
11. VAT rule: once the owner approves the rule chosen in Step 1 (spike 2), it is fixed.
12. Providers: a provider or paid service the owner approved (recorded in `docs/DECISIONS.md`) is not swapped without asking.

## 3. Now

Update this block at the end of every work session and at every status change.

- Current step: 3 (not started)
- Branch: none yet
- State: todo
- Next action: wait for the owner to bring the shop answers and to say that Step 3 starts; then confirm the "Before Step 3" owner tasks (plan Part G), create `step-3-...` from the latest `main`, and in the first Step 3 entry record the CI run of the Step 2 merge on `main` and add the test that `/bench` answers 404 on production (owner request)
- Last approved merge: Step 2, approved by the owner on 2026-11-28
- Owner decisions in force: VAT rule D-13 (fixed); no branch protection, CI and `guard` are the lock (D-9); on the production database the agent never confirms a migration itself (RUNBOOK); shop assumptions D-15 until the shop answers arrive; PINs of 4 to 8 digits and owner routes in Step 4 (D-20)
- Open owner items: the accountant signs `docs/accountant/reference-figures-ar.html` (figures stay "not final" until then); shop answers; "Before Step 3" tasks in plan Part G
- Blockers: none

## 4. The six steps

Status values: `todo`, `in progress`, `awaiting approval`, `merged`. "Build" and "Done when" for each step are in `docs/CASHIER_PLAN_V1.md`, Part F.

| Step | Goal | Status | Detail |
|---|---|---|---|
| 1 | Guardrails and proofs: a wired project where unverified work cannot pass, plus four spikes | merged (approved 2026-11-25) | Part F, Step 1 |
| 2 | Money core, database and sale API with a faked signer | merged (approved 2026-11-28) | Part F, Step 2 |
| 3 | ZATCA: sign, QR, report exactly once, credit notes | todo | Part F, Step 3 |
| 4 | Plain owner web panel | todo | Part F, Step 4 |
| 5 | Android cashier app: full sale flow, printed | todo | Part F, Step 5 |
| 6 | Hardening and go-live | todo | Part F, Step 6 |

## 5. Working loop for a step

1. Read section 3, the step's section in the plan, the newest entry in `docs/PROGRESS.md`, and `docs/DECISIONS.md`.
2. Check that the owner tasks for this step (plan Part G) are done. If one is missing, ask.
3. Create the branch from the latest `main`. Set the status to `in progress` in sections 3 and 4.
4. Write a short plan for the step in `docs/PROGRESS.md` before writing code.
5. Build in small commits. New behaviour and its tests go in the same commit series; a bug fix starts with a failing test.
6. Review your own diff against section 2, section 6 and the step's "Done when" list.
7. Run every check for the whole project (section 7), including tests from earlier steps. CI must be green on the branch.
8. Update `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/OUTCOMES.md` (each outcome touched maps to a named test), and sections 3 and 4 (`awaiting approval`).
9. Print the end-of-step report (section 9) and stop. Do not merge and do not start the next step.
10. When the owner replies "تمام" or "go": re-run every check on the latest branch state. If anything is red, do not merge; report it.
11. If green: commit the status change (`merged`, date of approval) on the branch, merge into `main`, confirm `main` is green, delete the branch.
12. If the owner reports a failure instead: fix it on the same branch, starting with a failing test, and return to item 6.

## 6. Coding rules that matter most

Full rulebook with reasons and checks: `docs/CODING_STANDARDS.md` (rule ids in brackets).

1. Money is integer halalas: `bigint` in Postgres, a branded type in TypeScript. No float type or float function touches an amount. [MON-1]
2. TypeScript money arithmetic exists only in `packages/money`, which is pure and imports nothing from the app. [MON-2]
3. One VAT rule, one named rounding function, the same integer formula in TypeScript and SQL, proven by a cross-check test. [MON-3, MON-4, MON-5]
4. Devices and the panel never compute a price, VAT or total. Prices, totals, store, actor and issue time come from the server. [MON-12, API-3]
5. Invariants live in the database: `NOT NULL` by default, named `CHECK`, `UNIQUE`, foreign keys; cross-row totals are re-verified at commit. [DB-1]
6. One business operation is one Postgres function in one transaction. TypeScript never does a multi-statement money write. [DB-9]
7. Invoice numbers come from a locked per-store counter row, never from a sequence. A failed issue uses no number. [DB-7]
8. Issued documents, lines, submissions and audit rows cannot be updated, deleted or truncated by any role. [DB-6]
9. Every state change writes its audit row in the same transaction. [DB-16]
10. Clients cannot reach tables. Row level security is on for every table, and nothing is granted to `anon` or `authenticated`. [DB-12, DB-13]
11. Every state-changing POST carries an `Idempotency-Key`. A database constraint makes one key equal one sale. Keys are never pruned. [API-5]
12. Every route authenticates, authorises and parses its input with a strict schema before any logic runs. [API-1, API-4]
13. Errors: expected failures are typed results from one error catalogue; responses never contain stack traces, SQL or secrets. [ERR-1, ERR-2, API-7]
14. Secrets are read in one validated env module. They never appear in the repository, the client bundle, the app or the logs. [SEC-1, ERR-6]
15. Tests use the real local database and fakes only at declared seams (signer, payment, clock, ids). No mocks of our own modules. [TST-5]
16. TypeScript is strict with zero lint warnings: no `any`, no `!`, no `@ts-ignore`, no floating promises. [TS-1 to TS-5]

## 7. Commands

Run from the repository root unless a row says otherwise. Docker Desktop must be running for the database commands.
Keep this table current when a command changes.

| Purpose | Command |
|---|---|
| Install everything | `npm ci`, then `npm run signer:install`, then `npx playwright install --only-shell chromium` (in `apps/web`) |
| Run every check for the whole project | `npm run check` (on the owner's Mac: `JAVA_HOME=/opt/homebrew/opt/openjdk@17 npm run check`) |
| Type-check | `npm run typecheck` |
| Lint | `npm run lint` (formatting: `npm run format:check`, fix with `npm run format`) |
| Unit tests, and one test file | `npm run test:unit`; `npx vitest run <path to file>` |
| Money package targets (TST-8) | `npm run test:money-coverage` (100% coverage); `npm run test:mutation` (score at least 85) |
| Database reset from zero, and database tests | `npm run db:reset`; `npm run db:test` (starts the local database, resets it, runs pgTAP) |
| Integration tests (local database) | `npm run test:int` (starts the local database; API tests run as `app_server`) |
| End-to-end (Playwright) | `npm run test:e2e` |
| Signer checks (run in `services/zatca-signer/`) | `composer check` (from the root: `npm run signer:check`) |
| Android checks | `npm run android:check` (unit tests, Android Lint, debug build). The Gradle project lives in `spikes/4-hello-receipt/` until Step 5 builds `apps/android/`. Needs a JDK 17: on the owner's Mac prefix the command with `JAVA_HOME=/opt/homebrew/opt/openjdk@17` |
| Guard check | `npm run guard` (compares with `origin/main`; another base: `npm run guard -- --base <ref>`) |
| Repository checks (secrets, env example, tsconfig, pins, outcomes map) | `npm run check:repo` |
| Web build as the host does it (CI job `host-build`; not part of `npm run check`) | in a clean clone, inside `apps/web`: `CI=1 npm install`, then `CI=1 npm run build`. Anything the web build needs must be declared in `apps/web/package.json` |
| Start the app locally | `npm run db:start`, then `npm run dev` (http://localhost:3000, health at `/api/health`, test bench at `/bench` with the token in `apps/web/src/server/local-settings.ts`) |
| Build `DATABASE_URL` for Vercel (macOS; password from the clipboard, never printed) | `npm run database-url -- --ca <certificate file> '<Transaction pooler string>'` (RUNBOOK "Building DATABASE_URL") |
| Regenerate generated files | `npm run contracts` (OpenAPI from the Zod schemas); `npm run accountant-page` (the accountant's page from the golden files) |

## 8. Stop and ask the owner when

- A requirement is unclear, or two parts of the plan, or the plan and this file, disagree.
- You need a secret, an account, a certificate, a device or a paid service.
- An action cannot be undone: dropping data, rewriting git history, anything on production data.
- A change would touch an outcome (plan Part D), the VAT rule, a provider, or a golden file.
- A migration removes or rewrites data.
- Official documentation contradicts an item in section 2.
- A test looks wrong, or the only way to get green is to weaken a check.

Ask in Arabic, in a few short lines: what you need, why, and the options if there are any.

## 9. Reporting to the owner

The owner does not read code. Write code, comments, commits and docs in English. Write to the owner in Arabic: short, numbered, no long paragraphs, no code.

End-of-step report, in this order:
1. What works now (2–5 bullets).
2. Acceptance checklist: numbered actions for the owner, each with its expected result.
3. Evidence: each check command you ran and its result (passed and failed counts).
4. Decisions recorded: id and one line each.
5. What the owner must do before the next step (plan Part G).
6. The question: "اعتمد الدمج في main؟"

Every migration gets a two-line Arabic summary: what changes, and what could go wrong.

## 10. When to open which file

| File | Open it when |
|---|---|
| `docs/CASHIER_PLAN_V1.md` | Start of a step (its Part F section); before building a concern (its Part E section); when touching an outcome (Part D) |
| `docs/CODING_STANDARDS.md` | Before writing or reviewing TypeScript, SQL, money, API or test code; the whole file once at the start of Steps 1 and 2 |
| `docs/PROGRESS.md` | Start of every session (newest entry); append an entry at the end of every session |
| `docs/DECISIONS.md` | Start of a step; before choosing a library or version; before departing from the plan |
| `docs/OUTCOMES.md` | When adding or changing a test that proves an outcome; before the end-of-step report |
| `docs/RUNBOOK.md` | Before any operation on staging or production |
| `apps/android/CLAUDE.md` | Loaded when you work in `apps/android/` |
| `services/zatca-signer/CLAUDE.md` | Loaded when you work in `services/zatca-signer/` |

## 11. Gotchas

Empty at the start. Add one line here only after the same mistake has happened twice.
