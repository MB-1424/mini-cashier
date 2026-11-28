# Changelog

What changed for the people who use the system. One section per merged step.

## Step 2: money core, database and sale API (merged 2026-11-28)

- The server prices every sale with the approved VAT rule; the handheld sends only items and
  quantities.
- A sale is paid in cash or recorded as a card payment, and its invoice is issued with a
  gapless number and an unbroken hash chain (signer still a stand-in until Step 3).
- Refunds as credit notes, for the owner panel of Step 4.
- Cashier sign-in with a PIN, locked after five wrong attempts.
- A test bench on staging to try sales by hand.

## Step 1: guardrails and proofs (merged 2026-11-25)

- Project skeleton, checks and CI. No user-facing feature yet.
- Staging: database migrated; `/api/health` reports the build and whether the database answers.
- Proofs: sample receipt printed on the Sunmi V2 Pro; sample invoices and a credit note accepted by
  ZATCA's developer sandbox with no error and no warning.
