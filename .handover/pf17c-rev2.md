# Hand-over: pf17c, review round 2

Status: finished

Session: `pf17c-rev2-a1`, branch `oracle/pf17c-rev2-a1` (commit only, nothing pushed). Model: Opus 5.6, effort high.
Started 23 Dec 2026, 05:19 EAT.

Task: one independent check of the Plansy source job failure alert after the fix of round 1.

## Founder said

Nothing typed in this session.

## Result

Verdict: **minors only**. 8 findings: 0 blockers, 0 majors, 6 minor, 2 low. The report is `.review/pf17c-r2.md`.

- Both majors of round 1 are fixed. I repeated each failing input and added at least two of my own for each.
- Findings 1 to 4 are new or left by the fix. The one to do first is finding 1: a mark left for weeks can hide a new failure.
- Findings 5 to 8 are the minor and low ones of round 1, still open by choice.

## For the merge

The branch no longer merges cleanly with `origin/main` (0730253ec). The only conflict is in
`docs/runbooks/scheduled-jobs.md`: both sides added a section at the same place. Keep both, main's first. The tests pass on
a copy merged that way.

## Tests

- Branch: jobs 117, monitoring 76, systemd 57 passed; 0 failed.
- Merged copy: jobs 117, monitoring 69 (no database parts), discovery pytest 305 passed and 28 skipped; 0 failed.

## Left

- Findings 1, 2 and 3 have small fixes. I tried them on a copy outside the repository, on my own cases only, not on the full
  suites. They can go in a later part.
- No code was changed. The monitoring tests made and dropped their own throwaway database. Nothing was left running.
