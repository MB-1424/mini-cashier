# Progress log

Append-only. Newest entry first. One entry per work session and one per status change.
Do not rewrite or delete an old entry; correct it with a new one.
The current status lives in the root `CLAUDE.md`, sections 3 and 4. Update both together with this log.
Decisions go in `docs/DECISIONS.md`; here, cite only their ids.

## Entry format

```
## <YYYY-MM-DD> — Step <N> — <in progress | awaiting approval | merged | blocked>
Branch:    step-N-short-name
Plan:      <first entry of a step only: the short plan, 3–8 lines>
Done:      <what was built or fixed, 1–5 bullets>
Evidence:  <each check command run, and its result: passed / failed counts>
Outcomes:  <outcome ids touched, each with its proving test name>
Decisions: <D-ids, or "none">
Owner:     <approval received ("تمام" / "go") with date, or what the owner must do>
Next:      <the next action>
Blockers:  <or "none">
```

## Log

<!-- First entry goes here when Step 1 starts. -->
