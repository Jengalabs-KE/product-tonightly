# Hand-over: plalerts rev1 (review round 1)

Status: finished
Model: opus, effort: high

What I did: I reviewed `oracle/plalerts` (24fe306) against main 9f031980b: the two alert producers from part al. The report is in `.review/plalerts-r1.md`.

Result: fix needed. 8 findings: 0 blockers, 2 majors, 5 minors, 1 low. Tests: pass.
- Major 1: no job calls the new producers, and the package does not export them. In production the old Thursday producer (every Crew member) and the old favourite-place producer (no cap, no offers) still run. The fix touches `src/jobs.ts` and `src/index.ts`, which were outside part al's files, so the fix brief must list them.
- Major 2: offer alerts at saved places go out as `deal_alert`, which has no switch on the settings screen. Turning off "New events at places you like" does not stop them.

Checks I ran (cloud container, local Supabase on 127.0.0.1):
- typecheck: pass
- unit tests: 159 passed
- lint of the whole package: pass
- all five database test files: 67 passed
- 6 probe tests of my own, removed afterwards, which confirmed findings 2, 3, 4 and 7

Nothing was fixed (report only). The probe file is not committed.

## Founder said

(nothing)
