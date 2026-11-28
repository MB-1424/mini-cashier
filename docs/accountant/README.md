# Reference figures for the shop's accountant

`reference-figures-ar.html` is one Arabic page: how VAT is calculated, example sales and refunds
with net, VAT, total, rounding and amount paid, and a signature block. Open it in a browser and
print it.

- The figures come from the golden files under `tests/golden/` (`baskets/` for sales, `refunds/`
  for credit notes against the "3 × 50.00" invoice). They were calculated independently of
  `packages/money`, and the sale figures match the documents that ZATCA's sandbox accepted in
  Step 1.
- The page is generated: `npm run accountant-page`. The test "is exactly what the golden files
  produce, so its figures are the tested ones" fails if the page and the golden files differ.
- **Status: not final.** The figures become the fixed reference when the accountant has signed
  the page. After that a golden file changes only with the owner's approval (the `guard` check).
