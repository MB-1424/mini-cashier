# Outcomes and the tests that prove them

Every guaranteed outcome O1–O15 (plan Part D) maps to at least one named automated test.
`npm run check:repo` verifies this file: a row marked `proven` must name a test that exists in
the named file (TST-2). A test name listed here does not change without updating this file.

Status values: `proven`, or `pending (Step N)` for the part of an outcome whose code is built in a
later step. An outcome may have several rows.

| Outcome | Proven by (test name) | File | Status |
|---|---|---|---|
| O1 | refuses a price sent by the device (O1) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O1 | refuses a total sent by the device (O1) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O1 | takes the issue time from the database clock, never from the device (O1) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O1 | a price sent by the device that differs from the item price is refused (O1) | `supabase/tests/database/write_functions.test.sql` | proven |
| O2 | no application column uses a float, money, zoneless timestamp, char, varchar or serial type | `supabase/tests/database/catalog_rules.test.sql` | proven |
| O2 | does not let a quantity, a rate or a plain bigint stand in for money | `packages/money/src/halalas.test.ts` | proven |
| O2 | on the net of every sampled VAT-inclusive amount | `packages/money/src/sql-cross-check.int.test.ts` | proven |
| O3 | reconciles: net is the sum of line nets, total is net + VAT, payable is total + rounding | `packages/money/src/money.property.test.ts` | proven |
| O3 | prices %s exactly as approved | `packages/money/src/golden.test.ts` | proven |
| O3 | a line whose amounts break the VAT rule cannot be stored (O3) | `supabase/tests/database/write_functions.test.sql` | proven |
| O3 | a sale whose totals do not match its lines cannot be committed (O3) | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O3 | a document VAT is the VAT of its net (O3) | `supabase/tests/database/table_constraints.test.sql` | proven |
| O4 | stores one sale for twenty identical requests sent at once (O4) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O4 | returns the same invoice for a repeated confirmation and issues no second one (O4) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O4 | sells 3 × 50.00 for 150.00, and a doubled confirmation issues one invoice | `apps/web/e2e/bench.spec.ts` | proven |
| O4 | repeating a refund request returns the first credit note (O4) | `supabase/tests/database/write_functions.test.sql` | proven |
| O5 | an issued document cannot be updated | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O5 | an audit row cannot be deleted | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O5 | the server role cannot update an issued or audit row (O5) | `supabase/tests/database/server_role.test.sql` | proven |
| O5 | keeps the price of a sale when the item price changes afterwards (O5) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O6 | numbers every issued invoice 1..n with no gap, no duplicate and an unbroken chain (O6, O7) | `apps/web/src/server/api-tests/issuing-under-load.int.test.ts` | proven |
| O6 | uses no number when the signer fails, and the retry gets the next number (O6) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O6 | the counter cannot move away from the documents it numbered (O6) | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O7 | numbers every issued invoice 1..n with no gap, no duplicate and an unbroken chain (O6, O7) | `apps/web/src/server/api-tests/issuing-under-load.int.test.ts` | proven |
| O7 | two documents never follow the same predecessor (O7) | `supabase/tests/database/table_constraints.test.sql` | proven |
| O7 | issuing advances the counter and its hash (O6, O7) | `supabase/tests/database/write_functions.test.sql` | proven |
| O8 | a sale cannot be paid without an approved payment and an invoice (O8) | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O8 | an invoice cannot exist for a sale that is not paid (O8) | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O8 | pays in cash and issues invoice number 1 with the stored amounts (O6, O8) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O9 | a payment is stored as pending before anything else happens (O9) | `supabase/tests/database/write_functions.test.sql` | proven |
| O9 | records a card payment with its approval reference (O9) | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O9 | an approved card payment carries the approval reference (O9) | `supabase/tests/database/table_constraints.test.sql` | proven |
| O9 | a payment whose result is unknown is never treated as approved (O9) | `supabase/tests/database/write_functions.test.sql` | proven |
| O10 | refuses to return more units than were sold (O10) | `apps/web/src/server/api-tests/credit-notes.int.test.ts` | proven |
| O10 | refunds the three units one by one: nets 43.48, 43.47, 43.48 add up to the invoiced 130.43 (O10) | `apps/web/src/server/api-tests/credit-notes.int.test.ts` | proven |
| O10 | a credit note cannot return units of another invoice (O10) | `supabase/tests/database/integrity_rules.test.sql` | proven |
| O10 | a credit note cites an invoice (O10) | `supabase/tests/database/table_constraints.test.sql` | proven |
| O11 | issuing writes the payment, sale and document audit rows (O11) | `supabase/tests/database/write_functions.test.sql` | proven |
| O11 | records the request id of a sale on its audit row | `apps/web/src/server/api-tests/sales.int.test.ts` | proven |
| O12 | asking to issue a paid sale again returns its invoice, never a second one (O4) | `supabase/tests/database/write_functions.test.sql` | proven |
| O13 | a cashier cannot create an item (O13) | `supabase/tests/database/write_functions.test.sql` | proven |
| O13 | does not let a cashier refund (O13) | `apps/web/src/server/api-tests/credit-notes.int.test.ts` | proven |
| O13 | refuses every cashier request from a device revoked after sign-in | `apps/web/src/server/api-tests/devices-and-sessions.int.test.ts` | proven |
| O13 | refuses every request of a cashier disabled after sign-in | `apps/web/src/server/api-tests/devices-and-sessions.int.test.ts` | proven |
| O13 | no application function can be executed by anon or authenticated | `supabase/tests/database/catalog_rules.test.sql` | proven |
| O13 | never writes a secret, even when a caller passes one | `apps/web/src/server/logging/logger.test.ts` | proven |
| O13 | never repeats the secret in the finding | `tools/checks/secrets.test.ts` | proven |
| O12 | — | — | pending (Step 5) |
| O14 | — | — | pending (Step 3) |
| O15 | — | — | pending (Step 3) |

## Notes

- O12 (printing): Step 2 proves the server side: a repeated confirmation returns the stored
  document and never issues a second one. The receipt drawn from that document, the reprint
  marked as a copy and the print retry are proven on the device in Step 5.
- O3 and O14: the golden figures are calculated independently and match what ZATCA's sandbox
  accepted in Step 1; they become final when the shop's accountant has signed
  `docs/accountant/reference-figures-ar.html`.
- O13 (no secret in the app): proven for the server and the repository here; the Android app
  is checked in Step 5.
