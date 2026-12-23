# Hand-over: pfgdelc-rev1 (independent review, round 1)

Status: finished
Model: Opus 5.6, effort high
Branch: oracle/pfgdelc-rev1-a1 (commit only, nothing pushed)
Task: check whether "a guest with only a link can delete their data" is right and safe to land on main.
Report: `.review/pfgdelc-r1.md`

## Result

Verdict: fix needed. No blocker, 3 majors, 4 low. Do not land it before the majors are fixed.

1. The guest's name and amount stay in the plan chat, in the split message the payer's app posts.
2. Someone with only the link can take a name the organiser added, delete, and so remove that person's part of a bill.
3. The migration number 20261223110000 is already used on main; the Supabase tool fails on the second file. Rename to 20261223120000.

The job's own tests pass; they do not cover 1 and 2. Each finding in the report has its input and the smallest fix.

## Notes

- No code was changed. My test files were only in the run folder.
- `fastsetup db create` refuses this project ("needs no test database"), so I used the repo's `apps/api/scripts/test-db.sh`.
  My databases `tonightly_pfgdelc_*` are dropped.
- `pnpm db:reset` was not run: it would wipe the shared local database. The number clash was shown with `supabase migration up`
  on my own database.
- Finding 2 touches question 2 in the job's hand-over (a bill still owed), which is still open for Nilay.

## Founder said

Nothing.

## Orchestrator said

- About 04:50: let a running test end, start no new one until "go on". Done; two runs that were only queued were withdrawn.
- Later: "go on", one run at a time, through bin/heavy, browsers with --workers=1. Done so.
