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
