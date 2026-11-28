# packages/contracts

The API contract (API-8): one Zod schema per request and response of `/api/v1`. The server
parses every request with these schemas and the API tests check every response against them.
`openapi.json` is generated from them (`npm run contracts`); a test fails if it is out of date.
Kotlin types for the cashier app are generated from `openapi.json` in Step 5. Decision D-18.

Amounts are integer halalas in fields named `...Halalas` (MON-10). Times are ISO 8601 UTC.
Changes to `/api/v1` are additive only (API-9).
