# plmainfx rev1: review hand-over

Status: finished
Model: opus, effort: high
Reviewing: oracle/plmainfx (head 054ee7db) against main (e85520bc)

Report: `.review/plmainfx-r1.md`. Round 1, 2 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only.

## In short
- The product fix in `slots.ts` is right and complete: after the lock stores the winning slot, the loaded plan now
  carries it, so K13, K22 and the re-pick close (K16) count from the slot, as plan/12 1.6 says. No other stale read.
- Both "test was out of date" calls are right (shape D is locked at share, so K13 and K22 exist; the check-in window
  has its own edge tests). No assertion was weakened; the new tests fail without the fix.
- Minor: plans locked on shapes B or C before this fix keep a re-pick close that is too early. Only staging test data.
- Low: the builder's hand-over names the model by its vendor ID.
- The code and tests here are identical to `oracle/plshape` and `oracle/plcancel`: land this branch, not those twice.

## Tests run
Two target files: 36 passed, 2 expected fail. Importers (16 files): 257 passed. All scenario walks: 33 passed,
11 expected fail. Lint and typecheck of `@tonightly/api`: clean. Details in the report.

## Founder said

Nothing.
