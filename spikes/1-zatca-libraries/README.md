# Spike 1 — which PHP ZATCA library

**Question.** Which library signs invoices and credit notes that pass ZATCA's validator and the
developer portal: `sevaske/php-zatca-xml` (plan default) or `khaledhajsalem/zatca-php`? The
choice must run on a PHP branch with security support.

**Answer: `khaledhajsalem/zatca-php` 1.2.1 on PHP 8.4.** Closed by `docs/DECISIONS.md` D-12.

## Method

- `../2-vat-rule/main.ts` writes 21 JSON documents: three candidate VAT rules × six baskets and
  a credit note (see spike 2). Every amount in them is a ready-made decimal string.
- `<library>/sign.php` builds the XML from one JSON document and signs it, without letting the
  library calculate anything. `run.sh <library>` signs all 21 and checks each one twice:
  with ZATCA's SDK validator, and with the compliance check of ZATCA's developer-portal sandbox.
- Dummy seller only (ZATCA's sample VAT number). The signing key was generated here and its
  certificate came from the sandbox (`khaledhajsalem/request-sandbox-csid.php`); both live under
  `out/`, which is not committed. No simulation or production system was touched.
- Run on 2026-11-25, PHP 8.4.27. Raw results: `results/<library>.tsv`.

## Result in the sandbox (ZATCA's current rules)

| Documents | khaledhajsalem 1.2.1 | sevaske 3.5.0 |
|---|---|---|
| Plan rule, price per line quantity (7 documents) | 7 pass, 0 warnings | 4 pass; 3 warn `invoiceTotal_QRCODE_INVALID` |
| Plan rule, price per unit (7) | 4 pass; 3 warn `BR-KSA-EN16931-11` | 2 pass; 5 warn |
| Unit-first rule (7) | 7 pass, 0 warnings | 2 pass; 5 warn `invoiceTotal_QRCODE_INVALID` |
| Errors | none | none |

Why sevaske warns: version 3.5.0 has no payable rounding amount (BT-114). The script added the
element itself, but the library's QR code still carries the total before rounding, and ZATCA
requires the amount due (BT-115) there. Every document whose total needs a rounding of even
one halala gets the warning, and outcome O14 allows zero warnings. The 4.0.0 release candidate
has the same gap (checked in its source).

## The SDK from zatca.gov.sa is out of date

The SDK the official page serves (`zatca-envoice-sdk-203`, CLI 3.0.8) rejected **all 42**
signed documents, including the ones the sandbox passes without a warning. Its rules predate
the current specification: it demands a line VAT equal to net × 15% without rounding
(`BR-KSA-50`), forbids a negative rounding amount (`BR-KSA-F-04`), and demands a buyer postal
code on a simplified invoice (`BR-KSA-67`). Even the libraries' own examples fail it. Its
bundled test certificate expired in 2024.
ZATCA's developer portal (sandbox.zatca.gov.sa) offers a newer SDK; that one is needed for the
validator job in CI (outcome O14, Step 3). Its page states that it needs a JDK between 11 and 15.

## Comparison

| | sevaske/php-zatca-xml 3.5.0 | khaledhajsalem/zatca-php 1.2.1 |
|---|---|---|
| Zero-warning documents under the chosen VAT rule | no | **yes** |
| Payable rounding amount (BT-114), QR total = amount due | no | yes |
| Price base quantity (BT-149) | class supports it, the mapper does not | yes |
| Signs offline; caller sets UUID, counter, previous hash, time | yes | yes (through `ZatcaInvoice` and `InvoiceSigner`; `ZatcaManager` is not used) |
| Caller supplies every amount | yes | yes, except the VAT of the tax subtotal, which the library derives as round(taxable × rate): the same formula as our rule, cross-checked by the document total |
| Installs on PHP 8.4, `composer audit` clean | yes | yes |
| Latest release | 3.5.0 (2026-04-12); 4.0.0-rc.1 | 1.2.1 (2026-11-13) |
| Packagist installs per month | about 19,000 | about 440 |
| Licence | MIT | MIT |

## Findings that shape Step 3

1. **A library never calculates our totals.** khaledhajsalem's own `calculateTotals()` on
   3 × 43.48 gives 150.01 for a 150.00 shelf total. The server computes every amount.
2. **Signing twice gives the same invoice hash but different XML bytes** (random signature).
   Determinism is tested on the hash and the unsigned XML; a signed document is stored once
   and never signed again (outcome O15).
3. Both libraries take amounts as PHP floats. The signer receives integer halalas; a test must
   prove that every amount printed in the XML equals the input, digit for digit.
4. khaledhajsalem is the smaller project (one maintainer, few installs). It is pinned to an
   exact version, upgraded only with the golden suite green, and sits behind `ZatcaProvider`,
   with a paid API provider as the fallback (plan E1).
