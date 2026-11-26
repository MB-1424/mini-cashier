# Golden files

Approved sample sales with their expected totals and documents (TST-9). One JSON file per case,
stable key order, fixed ids and times inside.

A file here changes only after the owner approves the change: it is a business decision
(CLAUDE.md section 2, item 6). The `guard` check fails when a file that is already on `main` is
changed or removed without an approval recorded in `tools/guard/approvals.json`.
Files are never regenerated automatically.

## What is here

- `baskets/`: sales. Input lines (shelf price and quantity) and every expected amount.
- `refunds/`: credit notes against the "3 × 50.00" invoice, whole and unit by unit.

The expected values were calculated independently of `packages/money` (plain integer
arithmetic, by hand of a one-off script that is not in the repository) and the sale figures
match the documents that ZATCA's sandbox accepted in Step 1.

**Status: not final.** The figures become the fixed reference when the shop's accountant has
signed `docs/accountant/reference-figures-ar.html`, which is generated from these files
(`npm run accountant-page`; a test fails if the page and the files differ).
