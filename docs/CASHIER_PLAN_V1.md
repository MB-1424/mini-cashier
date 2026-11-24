# CASHIER_PLAN_V1 — Mini Cashier for One Shop (Version 1)

> Build plan and engineering guide for Claude Code.
> Owner: Abdulrahman (solo owner, does not read or review code; he tests and approves).
> Status of this file: the copy at `docs/CASHIER_PLAN_V1.md` in the repository is the source of truth for V1; the copy in the owner's Claude project is a mirror. Last updated: 2026-11-24.
> The root `CLAUDE.md` is the plan at summary level and records status; this file holds the detail.
> Background research (owner's Claude project, not in the repository): `CASHIER_PLAN_OUTLINE.md`.

**Assumptions to confirm with the shop (owner task, see Part G):**
1. The shop is on ZATCA Phase 1 today and is expected to fall under Wave 25 (Phase 2 integration by 1 February 2027). This system will not be live by then. The shop keeps a compliant system of its own until this one has passed ZATCA simulation. This plan builds Phase 2 properly and without a deadline.
2. Shelf prices include 15% VAT.
3. The shop's card provider is not known yet. V1 records card sales only ("Level 0"); it does not process cards.

---

## 0. How to read this file

| Part | What it is | Binding? |
|---|---|---|
| A. Goals and scope | What we build and what we do not | **Mandatory** |
| B. Better-way rule | When you may depart from the engineering guidance | **Mandatory** |
| C. Working process | How every step is executed, approved and merged | **Mandatory** |
| D. Guaranteed outcomes | Behaviours that must always hold, however they are built | **Mandatory** |
| E. Engineering guidance | Researched, recommended ways to build | **Advisory** (Part B applies) |
| F. Steps 1–6 | The ordered build steps with done-criteria | **Mandatory** |
| G. Owner tasks | Things only the owner can do | Information |

The steps, the process, the scope and the outcomes are fixed. The methods in Part E are the recommended default, not a cage.

Communication: write code, comments, commits and docs in English. Write every report to the owner in **Arabic, short, step by step, no long paragraphs**.

---

## A. Goals and scope

### A1. Product in one paragraph
A small cashier for ONE VAT-registered shop in Saudi Arabia. A cashier holds a Sunmi handheld with a built-in printer, picks an item from a list, enters a quantity, sees the total, takes cash or records a card payment, and prints a ZATCA-compliant simplified tax invoice. Every sale is stored on the server. The shop owner manages items, users and reports from a simple web panel.

### A2. Goals for V1
1. **Correct money and tax.** Totals, VAT and invoices are right every time and proven by tests.
2. **Strong backend.** Adding a feature later must not break an earlier one. This comes from tests and database rules, not from hope.
3. **Professional and documented.** A reader of the repository can see how it works, why each decision was made, and how to run and restore it.
4. **Plain frontend for now.** Light background, cards, modern, Arabic RTL. A real design will be applied later by changing one token file.
5. **Operable by one person** at low running cost.

### A3. Roles
| Role | Who | Can do |
|---|---|---|
| `owner` | Shop owner / manager | Web panel: items, prices, users, devices, invoices, refunds, reports |
| `cashier` | Shop employee | Handheld only: sign in with code + PIN, sell, print, reprint |
| `support` | Abdulrahman | Read-only view for diagnosis; device enrolment; no selling |

### A4. In scope for V1
- Device enrolment, cashier sign-in (code + PIN).
- Item list, quantity, cart, server-computed total with VAT.
- Payment: cash; card recorded with an approval reference (the card itself is taken on the shop's existing terminal or the provider's own app).
- Simplified tax invoice: ZATCA Phase 2 signing, QR, reporting, and credit notes for refunds.
- Printing on the Sunmi built-in printer; reprint marked as a copy.
- Owner web panel: items and prices, users and PIN reset, devices, invoice list and detail with ZATCA status, refund, daily and date-range totals, CSV export.
- Audit log, backups, monitoring, runbook.

### A5. Out of scope for V1 (do not build)
- Card processing inside the app (SoftPOS SDK). Leave the seam described in E8.
- Offline selling or offline invoice issuing. Online-first: no connection means no sale, with a clear message.
- Multi-shop features. Keep a `store_id` column, nothing more.
- Discounts, split payments, shifts and Z reports, inventory, barcode scanning, B2B (standard) invoices, weighed items.
- The final visual design.

If something outside this list seems necessary, stop and ask the owner.

---

## B. Better-way rule

The rule is written once, in section 1 of the root `CLAUDE.md`, and applies to this whole file. In short: you are the expert in writing code; Part E and anything marked advisory are free to improve once the alternative is better for this project, verified, harmless to later steps and outcomes, and recorded in `docs/DECISIONS.md`.

Fixed and outside the rule: scope (A), process (C), outcomes (D), step order (F), the VAT rule once the owner approves it, and providers the owner approved. When unsure which kind something is, treat it as fixed and ask.

---

## C. Working process (mandatory)

### C1. One step, one branch
- Work on exactly one step from Part F. Do not start the next one.
- One branch per step: `step-N-short-name`. Never commit directly to `main`.
- At the start of a step read: root `CLAUDE.md` section 3, this file's step section, the newest entry in `docs/PROGRESS.md`, `docs/DECISIONS.md`, and the relevant part of `docs/CODING_STANDARDS.md`. Then write a short plan before writing code.

### C2. Definition of done for every step
A step is done only when **all** are true:
1. Every item in the step's "Done when" list is met.
2. All checks are green **for the whole project**, including tests from earlier steps: type-check, lint, unit, database, integration, end-to-end, Android, and the guard check (C4).
3. CI is green on the branch.
4. `docs/PROGRESS.md` is updated; sections 3 and 4 of the root `CLAUDE.md` are updated; decisions are recorded in `docs/DECISIONS.md`; `docs/OUTCOMES.md` maps every outcome touched to a named test.
5. You have printed the end-of-step report and the owner acceptance checklist in Arabic, and stopped.

### C3. Merge rule
- You (Claude Code) have full access to the repository and you perform the merge yourself.
- Merge the step branch into `main` **only after the owner replies with an explicit approval** ("تمام" / "go") to the end-of-step report. No approval, no merge.
- Before merging: re-run the full check suite on the latest branch state. If anything is red, do not merge; report it.
- Commit the status change (`merged`, date of approval) on the branch before merging. After merging: confirm `main` is green and delete the branch.

### C4. Tests are the safety net, never the obstacle
- New behaviour comes with tests in the same branch. A bug fix starts with a failing test.
- **Never** delete, skip, weaken or `.only` a test, a database constraint, a trigger or an access rule to get green. If a test looks wrong, stop and tell the owner why.
- `CLAUDE.md` and this file are guidance; the locks are the CI `guard` check and, where the GitHub plan allows it on a private repository, branch protection on `main`.
- A CI `guard` check fails the build if the number of tests drops, a test is skipped, an already-merged migration file is edited, or a file under `tests/golden/` changes. A golden-file change is a business decision: explain it to the owner in Arabic and get approval first.

### C5. When to stop and ask
Stop and ask the owner (Arabic, brief) when:
- A requirement is unclear or two parts of this plan conflict.
- You need a secret, an account, a certificate, a device or a paid service.
- An action cannot be undone (dropping data, rewriting history, anything on production data).
- Any change to an outcome in Part D, the VAT rule, a provider, or a database migration that removes or rewrites data.

### C6. Secrets, production and migrations
- Never commit secrets, keys or certificates. Keep `.env.example` current. Never print secret values.
- Schema changes only through migration files, forward-only. Every migration gets a two-line Arabic summary for the owner: what changes, what could go wrong.
- Never run a destructive command against the production database. Production changes happen only after the owner approves them.
- The ZATCA private key and certificate live only in the signer service's secret store. The Android signing key has two offline copies held by the owner.

### C7. `docs/DECISIONS.md` entry format
```
## D-<number> — <short title>            (date, step N)
Plan said:        <what Part E recommended>
Done instead:     <what you built>
Why it is better: <concrete reasons for this project>
Future check:     maintenance / cost / security / lock-in / SoftPOS add-on
Verified by:      <doc links, test names>
Rollback:         <how to return to the plan's approach>
```
Record here also: version choices, spike results, accepted risks.

### C8. End-of-step report (to the owner, in Arabic)
1. What now works (2–5 bullets).
2. Owner acceptance checklist: numbered actions with the expected result of each.
3. Evidence: each check command you ran and its result (passed and failed counts).
4. Decisions recorded (IDs, one line each).
5. What the owner must do before the next step.
6. The question: "اعتمد الدمج في main؟"

---

## D. Guaranteed outcomes (mandatory, method is free)

Each must hold at all times and be proven by at least one automated test listed in `docs/OUTCOMES.md`.

**Money and documents**
- O1. Prices, totals and issue time come only from the server. Values sent by the device change nothing.
- O2. Money is stored and computed as integer halalas. No floating-point type in the schema or money code.
- O3. Every document follows the one VAT rule and its totals reconcile. The database rejects a row that breaks them.
- O4. One client request id, repeated or sent concurrently, yields one sale, one document, one counter value.
- O5. Issued documents, their lines, submissions and audit rows cannot be updated or deleted by any role. Editing an item never changes an existing sale.
- O6. The invoice counter rises by exactly 1, with no gaps or duplicates, under 50 concurrent confirmations. A failed issue uses no number.
- O7. Each document's previous-hash equals its predecessor's hash. A forked chain cannot be stored.
- O8. An invoice exists if and only if its sale is `paid`. Payments equal the amount payable.

**Payments and refunds**
- O9. A sale becomes `paid` only with an approval record (cash: the cashier; card: the cashier plus a reference). A pending payment is stored before any provider call; an `unknown` result is resolved only by reconciliation or an audited action.
- O10. A credit note cites one invoice of the same store. Total refunds never exceed the quantity or amount sold.

**Access, audit, printing**
- O11. Every state change writes its audit row in the same transaction.
- O12. A printed receipt shows exactly the stored document. A reprint is marked as a copy. A print retry creates no document.
- O13. A cashier cannot perform owner actions. A disabled user or revoked device cannot sell. Clients cannot reach tables directly. No secret is in the repository, the app or the logs.

**ZATCA**
- O14. Every golden document passes ZATCA's validator with zero errors and zero warnings.
- O15. After ZATCA is unreachable and recovers, each document is reported exactly once and never re-signed. A document unreported for 1 hour raises an alert.

---

## E. Engineering guidance (advisory — Part B applies)

Nothing below was executed during research; it rests on documentation. Step 1 proves the risky parts. Where current official documentation disagrees with this text, the documentation wins; record the difference in DECISIONS.

### E1. Stack (verify current stable versions in Step 1 and record them as D-1)
| Concern | Recommended | Notes |
|---|---|---|
| Device app | Native Kotlin + Jetpack Compose, thin client | Sunmi and NearPay libraries are first-party for Kotlin |
| Receipt | Device draws one 384-px bitmap (Arabic text + QR) from server data; Sunmi printer library behind `ReceiptPrinter` | Avoids Arabic shaping problems in printer text mode |
| Backend API | Next.js Route Handlers under `/api/v1`; the only door for device and panel | `strict` plus the extra flags in `docs/CODING_STANDARDS.md` TS-1; lint runs through the ESLint CLI |
| Business rules | Arithmetic in one pure package `packages/money`; writes and invariants in Postgres functions, constraints and triggers | A calculation bug cannot be stored |
| Database | Supabase Postgres; separate staging and production projects | Use the new publishable/secret keys |
| ZATCA Phase 2 | Open-source PHP library inside a small stateless signer service with three calls: `onboard`, `sign`, `report` | Default `sevaske/php-zatca-xml`; runner-up `khaledhajsalem/zatca-php`; paid API provider as fallback behind the same interface. The chosen library must support a PHP branch that still has security support |
| Web panel | Same Next.js app, Tailwind, Arabic RTL, all colours/radius/fonts in one token file | Later restyle = edit tokens |
| Hosting | Vercel (paid plan before real use) + a small always-on container for the signer | Hobby tier is non-commercial |
| Background jobs | `zatca_outbox` table drained by a scheduled job, backoff with jitter | Never re-sign on retry |
| Monitoring | Error monitoring for API, signer and Android + an uptime check on `/api/health` | Choose and record in DECISIONS |
| CI | GitHub Actions | All checks plus `guard` (C4) |

### E2. Repository layout (one private repository)
```
apps/web/               Next.js: /api/v1 and the owner panel
apps/android/           Kotlin cashier app
services/zatca-signer/  PHP signer (Docker)
packages/money/         pure money and VAT arithmetic + tests
packages/contracts/     OpenAPI contract → TypeScript and Kotlin types
supabase/               migrations, pgTAP tests, seed
tests/golden/           approved sample sales with expected totals and documents
spikes/                 Step 1 proofs (kept)
docs/                   CASHIER_PLAN_V1, CODING_STANDARDS, PROGRESS, DECISIONS, OUTCOMES, ARCHITECTURE, RUNBOOK, TEST_STRATEGY, CHANGELOG
CLAUDE.md               root: summary plan and status
apps/android/CLAUDE.md, services/zatca-signer/CLAUDE.md   per-folder rules
```
Code-writing rules: `docs/CODING_STANDARDS.md`.

### E3. Money and VAT rule (default; Step 1 spike decides)
- Amounts are `bigint` halalas; the VAT rate is stored in basis points; quantities are whole units.
- Shelf prices include VAT. Line net = round-half-up(line gross × 100 / 115). Net total = sum of line nets. VAT = round-half-up(net total × 15%). Total = net + VAT.
- Any 1–2 halala gap between that total and the shelf total goes to the invoice's payable rounding amount, so the customer pays the shelf price.
- This rule must be run through ZATCA's validator with awkward baskets (3 × 50.00, 13 × 100.00, a 10-line basket) before any pricing code is final, and the shop's accountant must sign the golden totals.

### E4. Issuing an invoice
One database transaction: lock the store's counter row → build the payload → call the signer → store XML, hash and QR → advance the counter → mark the sale `paid` → write audit and outbox rows → commit. Signer failure = rollback; no number is used. The whole sale is one Postgres function call or one direct-connection transaction. The issuing transaction sets lock and statement timeouts; spike 3 measures holding the counter lock across the signer call.

### E5. ZATCA
- The signer holds the private key and certificate; the rest of the system never sees them.
- Onboarding uses a one-time code from the shop's own Fatoora account: first the simulation environment, production only in Step 6.
- Reporting: first attempt right after issue; retries from the outbox; states `REPORTED`, `REJECTED`, `SUBMISSION_FAILED`.
- A rejected document keeps its number and hash slot. A failed submission resends the same signed XML.
- Refund = credit note that cites the original invoice.

### E6. Authentication
- Owner and support: Supabase Auth with a second factor; server-side sessions.
- Device: one-time enrolment code → random token, only its hash stored, revocable from the panel.
- Cashier: user code + PIN checked on the server, lock after 5 failures, short session token.
- Hashing of PINs and tokens: `docs/CODING_STANDARDS.md` SEC-2 to SEC-4 (Argon2id with a pepper; tokens stored only as hashes).

### E7. Android app
- Four screens: enrol, sign-in, sell (list + cart + total), result/print. No money arithmetic on the device.
- A small on-device journal of the in-flight sale with its request id, so a crash or retry never creates a second sale.
- Staging build prints "TEST" on every receipt.
- Device token stored in DataStore encrypted with Tink under a Keystore key.
- Decide `minSdk` in Step 1: the V2 Pro is API 25; the later SoftPOS SDK needs 26 or higher.

### E8. Payment seam (for the later SoftPOS add-on)
A `PaymentProvider` interface on the device and server. V1 implementations: `cash` and `card-recorded`. The `payments` table already has `intent_uuid` and the states `pending`, `approved`, `declined`, `unknown`. Rule: store the pending payment before calling any provider; resolve `unknown` by asking the provider for that id. The app's `applicationId` and signing key never change.

### E9. Testing strategy
| Layer | Tool | What it proves |
|---|---|---|
| Money | Vitest + property-based tests + mutation testing + golden files | The VAT rule on every case, including awkward totals |
| Database | pgTAP | Constraints, immutability, counter, chain, access rules |
| API | Vitest against local Supabase with a fake signer | Replay, 50 concurrent, signer failure, crash between payment and issue |
| Signer | PHPUnit + golden XML through ZATCA's validator | Documents are valid |
| Web | Playwright (few flows) | Owner panel paths and role limits |
| Android | JUnit, Compose tests on the JVM, receipt-bitmap golden, emulator flows | Sale flow, printing content. Screenshot/golden tool chosen in Step 1: Google's own plugin is unmaintained and its replacement is experimental |
| Device | Owner's manual checklist | Real printer, real Wi-Fi drop |

Targets: 100% branch coverage and a mutation score of at least 85 on `packages/money` only. No global coverage percentage.

---

## F. Build steps (mandatory order)

Each step ends with the report in C8 and waits for the owner's approval before the merge.

### Step 1 — Guardrails and proofs (no features)
**Goal:** a wired project where unverified work cannot pass, and proof that the risky choices work.

Build:
- Monorepo skeleton (E2), docs skeleton, `.env.example`.
- Copy in the prepared root `CLAUDE.md`, the two per-folder `CLAUDE.md` files, `docs/CODING_STANDARDS.md` and `docs/PROGRESS.md`; fill in the Commands section; build the small custom checks the standards name; turn on branch protection for `main` if the GitHub plan allows it.
- CI with every check present, including `guard`; one real passing test per tool.
- Staging database and staging deploy; `/api/health`.
- Spikes, each closed by a DECISIONS entry:
  1. Sign a set of golden invoices and credit notes with both PHP libraries and run them through ZATCA's validator and developer portal. Choose the library (it must run on a PHP branch that still has security support).
  2. Run the awkward baskets through the validator. Fix the VAT rule.
  3. 50 concurrent confirmations with a slow, failing fake signer. Fix the issue pattern.
  4. "Hello receipt" APK: Arabic text and a QR printed on the Sunmi device.

Done when:
- A fresh clone runs with the documented commands; CI is green and a deliberately failing test turns it red; `guard` blocks a deleted test.
- The four spikes have results and decisions recorded.
- The owner scans the printed QR with his phone.

### Step 2 — Money core, database and sale API (signer faked)
**Goal:** a correct, idempotent, immutable sale record behind a tested API.

Build:
- `packages/money`; schema with constraints and immutability triggers; Postgres functions for sale, payment, issue, cancel, credit note.
- Device enrolment, cashier sign-in, sessions; items and users API; audit log.
- `PaymentProvider` and `ZatcaProvider` interfaces with fakes; OpenAPI contract.
- A bare staging "test bench" page to try sales by hand.

Done when:
- Outcomes O1–O13 each map to a named passing test in `docs/OUTCOMES.md`.
- Money package meets the targets in E9; migrations run from zero.
- The owner checks golden totals with a calculator and the shop's accountant, and tries sell, double-submit and cancel on the test bench.

### Step 3 — ZATCA: sign, QR, report, credit notes
**Goal:** real signed documents reported to ZATCA exactly once.

Build:
- Signer deployed; real `ZatcaProvider`; onboarding command and runbook page.
- Outbox drain with backoff; alerts for 1 hour unreported and for rejection.
- Simulation onboarding with the shop's one-time code.

Done when:
- An invoice and a credit note pass the developer portal and simulation with zero errors and zero warnings (O14).
- An outage test ends with each document reported once and never re-signed (O15).
- The owner scans the QR with the ZATCA app and sees statuses change.

### Step 4 — Owner web panel (plain)
**Goal:** the shop owner runs his data without calling the developer.

Build:
- Sign-in; items and prices; users and PIN reset; device enrol and revoke.
- Invoice list and detail with ZATCA status; refund → credit note.
- Daily and date-range totals; CSV export.
- Light, card-based, Arabic RTL, token-based theme.

Done when:
- Playwright flows and role tests pass; no style value exists outside the token file.
- The owner completes the panel checklist on staging.

### Step 5 — Android cashier app
**Goal:** the full sale flow on the handheld, printed.

Build:
- Enrol, sign-in, item list, cart, server total, Cash, Card (recorded), print, reprint marked "نسخة", credit-note print, clear offline message.
- In-flight journal; `ReceiptPrinter`; staging flavour; signed APK built by CI from a tag.

Done when:
- Automated Android tests pass; O4, O9 and O12 are proven from the device side.
- On the real device: confirm-to-print under 3 seconds; the QR scans first time; double tap, Wi-Fi off mid-sale and paper-out behave as the checklist says.

### Step 6 — Hardening and go-live
**Goal:** a safe production start.

Build and verify:
- Nightly off-site backup and one real restore drill; error and uptime alerts.
- `docs/RUNBOOK.md`: onboarding, a document that will not report, device lost, restore, release an app update.
- Short Arabic cashier guide.
- Recommended before real use: a few hours of outside expert review of (1) VAT rule and ZATCA documents, (2) the Postgres core, (3) security and backups.
- Production onboarding with the shop's one-time code; pilot days beside the shop's current method; tag `v1.0.0`.

Done when:
- The restore drill succeeded and is written up.
- Pilot reconciliation shows zero unexplained differences between this system, the cash count and the card settlement report.
- The owner and the shop confirm.

**After V1 (not in this plan):** SoftPOS SDK, offline queue, the real design, more shops, shifts, discounts.

---

## G. Owner tasks (cannot be done by Claude Code)

| When | Task |
|---|---|
| Before Step 1 | Create the private GitHub repository and give Claude Code access; Supabase (staging) and Vercel accounts; Android Studio on the MacBook; Sunmi V2 Pro with paper and USB debugging on |
| Before Step 1 | Ask the shop: received a ZATCA Phase 2 notice? yearly revenue above or below SAR 375,000? who holds the Fatoora login? which card provider? how many items, cashiers and devices? |
| During Step 1 | Tell the shop it needs its own compliant system until this one passes ZATCA simulation |
| Before Step 2 ends | Review the golden totals with the shop's accountant |
| Before Step 3 | Account for the signer host; a one-hour session with the Fatoora account holder for the simulation code |
| Before Step 4 | Domain name for the API and panel |
| Before Step 5 | Buy the Sunmi V3 (Google-certified version with NFC) if card-by-tap is wanted later; choose where the two signing-key copies are kept |
| Before Step 6 | Paid plans for production (database and hosting); production code session with the shop; pilot dates; written warranty and maintenance terms with the shop |
| Every step | Run the acceptance checklist and reply "تمام" or report what failed |

---

## Appendix 1 — `CLAUDE.md`

The root `CLAUDE.md` is maintained as its own file at the repository root. It is not reproduced here.
