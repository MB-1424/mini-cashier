# packages/money

The only place where TypeScript does money arithmetic (MON-2). Pure: no I/O, no clock, no
randomness, no import from outside this folder (checked by `npm run check:repo`).

- Amounts are integer halalas held as branded `bigint` values (MON-1, MON-6, decision D-16).
- `divideHalfUp` is the one rounding function (MON-4).
- `priceDocument` is the one VAT rule (MON-3, decision D-13).
- `allocate` splits an amount without losing a halala (MON-8); `priceRefund` uses it.

Targets (TST-8): 100% branch coverage and a mutation score of at least 85.
Commands: `npm run test:unit`, `npm run test:money-coverage`, `npm run test:mutation`.
