# pfe2e-p1: old browser tests that fail on main

Status: started

Model: Sonnet (claude-sonnet-5-6), effort medium. Run: pfe2e-p1-a1. Branch: oracle/pfe2e-p1-a1.

Starting point: the branch was made at 76cfb9e5c (16 commits behind origin/main, none of its own). The order says
start from origin/main, so it was moved to origin/main 098a9d0b7 with `git reset --keep` before any commit.
My own work is `098a9d0b7..HEAD` only.

## Founder said
(nothing yet)

## Where it stands
Holding all test, build and browser runs since the orchestrator asked for a quiet server (kit full tests),
until it writes "go on".

First base run, consumer web (desktop and low-end-android, around 04:45 Nairobi): 23 passed, 10 failed.

| Test | Cause (from the run and the code) | State |
| --- | --- | --- |
| f02 home, both sizes | Test old: the "Events tonight" heading went when pb3 made the home page the Today feed | fix after "go on" |
| f02 Ask, both sizes | Looks time-of-day dependent ("tonight" at 04:45 gives "Closest we have"); not proved | check after "go on" |
| f03-report-claim "reports a problem once", desktop | Test old: reopens the sheet while it is still sliding away | edit written, not run |
| f03-report-claim, all 4 low-end | networkidle not reached in 60 s; to be run again alone | open |
| f04 group plan, lock step | Test old: Square up is now the night screen, no "Work it out", no tip by default | edit written, not run |

Already fixed on main (skipped): f04's "Phone number" label, and the f03-place-page "Get tickets" case (both pass).
`tests/e2e/web`: 14 passed, 101 skipped (`fixme` stubs), run once.
Still to run: guest mock, guest real API, page weight, journey, venue and guest walk scripts, and every list a second time.

Uncommitted edits: `f04-group-plan.spec.ts`, `f03-report-claim.spec.ts` (waiting for a run).

## Notes for the next run
- Ports 5180 and 5187 are held by other programs: web 5181, API 5183.
- Own databases on the local Supabase stack: tonightly_pfe2e_web, tonightly_pfe2e_guest (drop at the end).
  `fastsetup` has no database set up for this project.
- Run scripts: `~/Work/run/pfe2e-p1-a1/run-consumer.sh <label>`, `run-guest.sh <label>`.
