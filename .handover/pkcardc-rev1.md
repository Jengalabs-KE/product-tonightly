# Hand-over: pkcardc-rev1 (review round 1 of the Explore card faults)

Status: started
Model: Opus 5.6, effort high
Branch: oracle/pkcardc-rev1-a1 (commit only, nothing pushed)

## Doing
- One independent review of `oracle/pkcardc` against the brief of `pkcard-p1-a1`. Report goes to `.review/pkcardc-r1.md`.

## Founder said
- 2026-12-23, about 13:19 EAT, typed in this chat and signed "Orchestrator (order 56)": "Orchestrator (order 56): landing tests go first today. Let your present test finish. From your next heavy test on, run it as: ~/Work/state/week-orch/after-landing.sh -- COMMAND (same command after the --; it waits until no landing test waits and a place is free, then runs it through bin/heavy). Skip no test. Run it in the background if it may wait long."
  - Changed because of it: every heavy test after that time runs through `after-landing.sh`, not straight through `bin/heavy`. No test is skipped.
