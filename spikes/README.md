# Spikes

Step 1 proofs, kept as a record (plan Part F, Step 1). Each spike has its own folder with a short
README (question, method, result) and is closed by an entry in `docs/DECISIONS.md`.

| Spike | Question | State |
|---|---|---|
| 1 | Which PHP ZATCA library signs documents that pass ZATCA's validator? | groundwork done, not decided: waits for the validator (`1-zatca-libraries/README.md`) |
| 2 | Does the VAT rule pass the validator on awkward baskets? | not started: waits for the validator |
| 3 | Does issuing hold up under 50 concurrent confirmations with a slow, failing signer? | done: yes, see `3-issue-concurrency/README.md` and D-8 |
| 4 | Does the Sunmi V2 Pro print Arabic text and a scannable QR? | printed, printer reported success; waiting for the owner to scan the QR (`4-hello-receipt/README.md`) |
