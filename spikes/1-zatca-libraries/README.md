# Spike 1 — which PHP ZATCA library

**Question.** Which library signs invoices and credit notes that pass ZATCA's validator and the
developer portal: `sevaske/php-zatca-xml` (plan default) or `khaledhajsalem/zatca-php`? The
choice must run on a PHP branch with security support.

**State: groundwork only. Not decided.** The validator (ZATCA's SDK) is not on the machine yet:
the official download page asks for acceptance of its terms, which is the owner's call.

Each library is installed in its own folder (`composer install` there). `sdk/` is where the
owner places ZATCA's SDK; it is not committed. No key or certificate is committed: the scripts
use the public sandbox test key that ships inside the libraries (under `vendor/`).

## What is known so far (2026-11-25, PHP 8.4.27, no network)

| | sevaske/php-zatca-xml 3.5.0 | khaledhajsalem/zatca-php 1.2.1 |
|---|---|---|
| Installs on PHP 8.4, `composer audit` clean | yes | yes |
| Declared PHP | `>=8.1` | `^8.0` |
| Latest release | 3.5.0 stable (2026-04-12); 4.0.0-rc.1 (2026-11-21) | 1.2.1 (2026-11-13) |
| Packagist installs per month | about 19,000 | about 440 |
| Licence | MIT | MIT |
| Signs offline (no call to ZATCA) | yes: `InvoiceSigner::signInvoice` | yes: `ZatcaInvoice::generateXml` then `InvoiceSigner::signInvoice` (its `ZatcaManager` signs and submits in one call, which we would not use) |
| Caller sets the UUID, counter, previous hash and time | yes | yes, through the lower-level classes |
| Caller supplies every amount | yes, all totals are inputs | possible through setters; its own `calculateTotals()` must not be used (see below) |
| `PayableRoundingAmount` (needed by the default VAT rule, plan E3) | not found in 3.5.0 | yes: `setPayableRoundingAmount` |
| Amount type | PHP float, printed with two decimals | PHP float |
| Extra runtime dependencies | sabre/xml, phpseclib, brick/math, a small API client | phpseclib, guzzle, chillerlan/php-qrcode |

## Findings that matter whichever library wins

1. **A library must never calculate our totals.** khaledhajsalem's `calculateTotals()` on
   3 × 43.48 (the tax-exclusive price of a 50.00 shelf item) gives 130.44 + 19.57 = **150.01**,
   one halala above the shelf total of 150.00. The server computes every amount under the one
   VAT rule (MON-3) and the signer only prints them.
2. **Signing the same document twice gives the same invoice hash but different XML bytes**
   (the signature is randomised). So "the same input gives the same document"
   (services/zatca-signer/CLAUDE.md rule 7) can be tested on the invoice hash and the
   unsigned XML, not on the signature or the QR, and a signed document is stored once and
   never signed again (outcome O15).
3. Both libraries take amounts as PHP floats. The signer will receive integer halalas and
   must format them itself, or the golden tests must prove that the float path cannot change
   a digit.

## Still to do (needs the validator)

- Sign the golden set (the awkward baskets of spike 2, a credit note) with both libraries.
- Run every document through ZATCA's SDK validator and the developer portal's compliance API.
- Choose the library and the PHP branch; close with a decision entry.
