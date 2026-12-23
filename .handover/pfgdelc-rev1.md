# Hand-over: pfgdelc-rev1 (independent review, round 1)

Status: started
Model: Opus 5.6, effort high
Branch: oracle/pfgdelc-rev1-a1 (commit only, nothing pushed)
Task: check whether "a guest with only a link can delete their data" is right and safe to land on main.
Report: `.review/pfgdelc-r1.md` (draft; three majors so far, verdict "fix needed")

## Where it stands

Waiting for "go on" from the orchestrator (quiet server for the kit update, asked at about 04:50, 23 Dec).
Nothing of mine is running. Two runs that were only queued were withdrawn so they do not start in the quiet time.

Still to run after "go on":
- the proof of finding 1 (the split message in the plan chat keeps the guest's name);
- ten pgTAP files on the merged tree;
- the job's own test against a deletion with four steps taken out;
- a look at the page at phone size, light and dark.

Then: finish the report, drop the databases `tonightly_pfgdelc_a` to `_f`, set `Status: finished`.

## Founder said

Nothing yet.

## Orchestrator said

- About 04:50: let a running test end, start no new one until "go on" (about 40 minutes); reading, writing and committing are fine.
