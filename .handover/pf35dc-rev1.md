# pf35dc-rev1: independent check, round 1

Status: finished
Model: opus (Opus 5.6), effort high
Branch: oracle/pf35dc-rev1-a1 (commits only, nothing pushed)

## Result
Verdict: minors only. No blocker, no major, 3 minor and 5 low findings (2 of the low ones were there before). Report: `.review/pf35dc-r1.md`.

## For whoever lands it
- The merge with main has one conflict, in `views.test.tsx.snap`. Take main's copy, then run `vitest run -u src/consumer/plan/_tests/views.test.tsx` in apps/web: 4 snapshots change.
- F6 is red on a clean checkout, because `createAccount` in `tests/journey/support/steps.ts` is broken on main. The one-line fix is in finding 7.
- Worth a small fix: the note says "You're in" to someone waiting in line or on Maybe (finding 1).
- Still open for another job: the phone's vote screen has the same fault as F6.

## How it was checked
- Unit tests, type check and lint on the job's branch; the new test on the old code; tests, web build and browser runs on a trial merge with main 098a9d0b7. main was fetched again at the end: nothing had moved in apps/web, tests/journey or the vote routes.
- The browser runs used ports 5188 and 5189 and a database of their own, because another session had 5186. That change, the one-line `createAccount` fix and my own test cases were only in the throwaway copy.
- No code was changed on this branch.

## Cleaned up
The two throwaway worktrees and the database `tonightly_pf35dc_journey` are removed. No server of mine is running.

## Founder said
- 2026-12-23, read at 04:54 (signed "Orchestrator"): "Orchestrator: the kit update runs its full tests soon and needs a quiet server. Let a test, build or browser run that is going now end, then start no new one until I write "go on" (about 40 minutes). Read, write code and commit in the meantime; if you are only waiting for a test, wait. Finish and hand over if your tests are already done."
  - What changed because of it: no test, build or browser run was started until "go on".
- 2026-12-23, between 04:54 and 05:18 (signed "Orchestrator"): "Orchestrator: go on. The kit update is done; tests, builds and browser runs may run again, one at a time and through bin/heavy, browsers with --workers=1."
  - What changed because of it: the browser runs went one after another, with one browser.
