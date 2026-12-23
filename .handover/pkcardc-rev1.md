# Hand-over: pkcardc-rev1 (review round 1 of the Explore card faults)

Status: finished
Model: Opus 5.6, effort high
Branch: oracle/pkcardc-rev1-a1 (commit only, nothing pushed)

## Result
- Verdict: minors only. Safe to land. Report: `.review/pkcardc-r1.md`.
- 3 findings: 0 blockers, 0 majors, 1 minor, 2 low. The two low ones were there before this job.
- The minor one: on the web, Not for me is still lost if a phone browser goes to the background and is then killed. No web screen uses this card yet.
- `oracle/pkcardc` (26e7018a0) merges cleanly with `origin/main` at c9c28b49e.

## Tests
- Card tests: web 184 of 184, phone 176 of 176. Phone app screens that use the card: 69 of 69. Typecheck and lint: 10 of 10 tasks.
- The new tests were also run on the old source: each row fixed in code has a test that fails there.
- My own test files were temporary and are removed. No code was changed, and no database was made.

## Left to do
- A real phone and iPhone Safari were not tried. The list is in `.handover/pkcard-p1.md`.
- Finding 3 belongs to the Today part (`apps/mobile/src/features/tonight/TillyPicks.tsx`).

## Founder said
- 2026-12-23, about 13:19 EAT, typed in this chat and signed "Orchestrator (order 56)": "Orchestrator (order 56): landing tests go first today. Let your present test finish. From your next heavy test on, run it as: ~/Work/state/week-orch/after-landing.sh -- COMMAND (same command after the --; it waits until no landing test waits and a place is free, then runs it through bin/heavy). Skip no test. Run it in the background if it may wait long."
  - Changed because of it: every heavy test after that time ran through `after-landing.sh`, not straight through `bin/heavy`. No test was skipped. The test running when the message came had been stopped, so it was run again.
