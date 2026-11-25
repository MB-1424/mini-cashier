# Spike 2 — the VAT rule on awkward baskets

**Question.** Shelf prices include 15% VAT and the customer must pay exactly the shelf total.
Which way of splitting that total into net and VAT does ZATCA accept without a warning?

**Answer: the plan's rule (E3), with the item price stated for the line's quantity.**
Approved by the owner on 2026-11-25 as the one VAT rule; recorded in `docs/DECISIONS.md` D-13.

## The rule

All amounts are integer halalas; "round" is half up.

1. Line shelf amount = unit shelf price × quantity.
2. Line net = round(line shelf amount × 100 / 115).
3. Line VAT = round(line net × 15 / 100). Line amount with VAT = line net + line VAT.
4. Net total = sum of the line nets. VAT total = round(net total × 15 / 100).
5. Total with VAT = net total + VAT total.
6. Payable rounding amount = shelf total − total with VAT (zero on most receipts, otherwise a
   halala or two, either sign). Amount due = shelf total.
7. In the XML the item price is the line net "per <quantity> units" (price base quantity), so
   that quantity × price equals the line net exactly.

## Method

`vat-rules.ts` holds three candidates, `baskets.ts` the baskets (3 × 50.00, 13 × 100.00, a
ten-line basket, 1 × 1.00, 100 × 0.95, Arabic item names) and `main.ts` writes them as JSON
(`documents/`), plus a credit note. Spike 1 signs each document and sends it to ZATCA's
developer-portal sandbox. Run: `node spikes/2-vat-rule/main.ts`, then `../1-zatca-libraries/run.sh`.

## Result (sandbox, signed with the chosen library)

| Candidate | Result | Rounding needed on the baskets |
|---|---|---|
| **Plan rule, price per line quantity** (chosen) | 7 of 7 pass, no warning | 0.00 or +0.01 |
| Plan rule, price per unit | 3 of 7 warn `BR-KSA-EN16931-11` (quantity × unit price is not the line net) | same amounts |
| Unit first: round one unit's net, multiply by quantity | 7 of 7 pass | up to −0.45 (100 × 0.95) |

Examples under the chosen rule:

| Basket | Net | VAT | Total with VAT | Rounding | Customer pays |
|---|---|---|---|---|---|
| 3 × 50.00 | 130.43 | 19.56 | 149.99 | +0.01 | 150.00 |
| 13 × 100.00 | 1130.43 | 169.56 | 1299.99 | +0.01 | 1300.00 |
| Ten lines | 280.95 | 42.14 | 323.09 | 0.00 | 323.09 |
| 100 × 0.95 | 82.61 | 12.39 | 95.00 | 0.00 | 95.00 |

Why not "unit first": its rounding grows with the quantity (45 halalas on 100 × 0.95) and
moves the reported VAT away from the VAT that is really inside the shelf price.

## Still open for Step 2

- The largest possible rounding per document: one line can be off by at most one halala after
  VAT, so the bound grows slowly with the number of lines. Step 2 proves the bound with a
  property test and the database rejects a document outside it.
- The shop's accountant signs the golden totals (plan Part G).
- A refund (credit note) repeats the amounts of the lines it refunds; the rule for a partial
  quantity is defined with the credit-note function in Step 2.
