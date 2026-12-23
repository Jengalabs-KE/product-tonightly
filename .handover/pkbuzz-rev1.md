# Hand-over: pkbuzz review, round 1

Status: started
Model: opus (Opus 5.6), effort high
Branch: oracle/pkbuzz-rev1-a1 (commit only, nothing pushed)

## What this is
One independent check of oracle/pkbuzz: the buzz line and Good for, web and phone. The report goes in `.review/pkbuzz-r1.md`.

## Done
- Nothing yet.

## Next
- Read the job's brief, then the diff, then test it with my own inputs.

## Founder said
2026-12-23 13:17 EAT (typed into this session, signed as the orchestrator):

> Orchestrator (order 56): landing tests go first today. Let your present test finish. From your next heavy test on, run it as: ~/Work/state/week-orch/after-landing.sh -- COMMAND (same command after the --; it waits until no landing test waits and a place is free, then runs it through bin/heavy). Skip no test. Run it in the background if it may wait long.

What I changed because of it: every heavy run after 13:17 goes through `after-landing.sh`. No test skipped.
