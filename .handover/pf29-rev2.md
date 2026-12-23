# Hand-over: pf29-rev2 (review, round 2)

Status: finished
Run: pf29-rev2-a1
Model: claude-opus-5-6, effort high
Branch: oracle/pf29-rev2-a1 (commit only, no push)

## Result
Verdict: fix needed. 0 blockers, 4 majors, 7 minors. The report is `.review/pf29-r2.md`.

All four round 1 majors pass on the inputs I repeated. My own inputs still fail:
1. Budget: a head count or a taxi price is now taken as the budget ("room for 60 max, budget 3000 each" gives 60). New with the fix, and worse than main.
2. Dates: "31 Dec jioni" still drafts a table for tonight. Worse than main.
3. Refusals: "we don't drink so skip the rooftop" drafts the rooftop. Same as main, worse than round 1.
4. Wishes: "there's no jazz bar near me, help" hides jazz. Worse than main.

It merges cleanly with `origin/main` at ce05c6e89. The merged tree was not tested.

## Tests
Agents 142 and 292 passed, ranking 40 passed, API 12 passed, typecheck and lint pass (from cache).

## Changed from the brief
- The API tests ran on the ask module's default test database, `tonightly_b28`, not on a private one from `fastsetup`. That was my mistake. The test set-up drops and rebuilds this database on every run, so another session testing the ask module at 08:43 on 23 December may have been cut off and should run again. I left the database in place, as other sessions use the same name.

## Left
- No code was changed. The suggested fixes were not tried.
- The probe scripts are in the run folder, which is removed when this part ends. Every input that matters is in the report.

## Founder said
Nothing.
