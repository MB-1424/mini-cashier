# Spike 3 — issuing under concurrency

**Question.** Plan E4 issues an invoice in one transaction that locks the store's counter row,
calls the signer while holding the lock, stores the document and advances the counter. Does
that hold up under 50 concurrent confirmations when the signer is slow and sometimes fails?

**Method.** A throw-away copy of the issuing core (`schema.sql`, schema `spike3`, never a
migration), the pattern in `issue-invoice.ts`, a fake signer with a delay and chosen failures
(`fake-signer.ts`), and `issue-invoice.int.test.ts` against the local Supabase Postgres 17.
Assertions are on the final database state only (TST-10). Run: `npm run test:int`.

**Result: the pattern is correct.** In every run the stored numbers were 1..n with no gap and no
duplicate, the counter equalled the number of documents, every previous-hash matched its
predecessor, and a sale whose signing failed or that was turned away used no number.

**Measured** (50 confirmations fired at once, pool of 20 connections, local database;
lock_timeout 3 s, statement_timeout 5 s):

| Signer takes | Issued | Turned away as busy | Median wait | Slowest |
|---|---|---|---|---|
| 50 ms | 50 | 0 | 1.5 s | 2.9 s |
| 100 ms | 50 | 0 | 2.9 s | 5.4 s |
| 200 ms | 50 | 0 | 5.5 s | 10.5 s |
| 500 ms | 29 | 21 | 8.2 s | 14.8 s |
| 2 s | 8 | 42 | 10.1 s | 16.2 s |

One confirmation alone, with an instant signer, takes about 6 ms of database time.
Issuing is serial per store by nature (each document needs its predecessor's hash), so the
throughput is one document per signer call. One shop with a few devices is far below that.

**Findings that shape Step 2**

1. `lock_timeout` does not bound the total wait for the counter. Postgres applies it to each
   lock attempt, and every waiter is woken and queued again whenever the counter row changes.
   `statement_timeout` is what bounds the total wait. Both are treated as one retryable
   "counter busy" result.
2. The limits are set with `set_config(..., true)` (the same as `SET LOCAL`) inside the
   transaction, so they are safe behind a transaction-mode pooler.
3. Waiting also happens in the application's connection pool, before the database sees the
   request. The pool wait needs its own limit, or a confirmation can wait far longer than the
   database limits suggest (the 200 ms row above).
4. The signer call needs its own HTTP timeout, shorter than the idle-in-transaction limit.

**Still to verify on staging** (when the project is linked): that a transaction stays pinned to
one backend through Supabase's transaction pooler while the signer call is in flight. The
Supabase documentation describes the pooler's limits but gives no idle limit.

Closed by `docs/DECISIONS.md` D-8.
