# Golden files

Approved sample sales with their expected totals and documents (TST-9). One JSON file per case,
stable key order, fixed ids and times inside.

A file here changes only after the owner approves the change: it is a business decision
(CLAUDE.md section 2, item 6). The `guard` check fails when a file that is already on `main` is
changed or removed without an approval recorded in `tools/guard/approvals.json`.
Files are never regenerated automatically.
