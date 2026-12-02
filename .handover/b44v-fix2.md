Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major in .review/b44v-r2.md (finding 1): the fix1 major-3 test inserted a 'confirmed' booking without confirmed_by, which the bookings_check constraint refuses.
I added confirmed_by 'venue' to that row and null to the other rows, so the insert is valid. No product code changed. Minors/lows were not touched (brief: majors and blockers only).
Files changed: apps/api/src/modules/venues/test/fix1.test.ts; .handover/b44v-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 [major] fix1.test.ts:57 insert violates bookings_check | column list now has confirmed_by; 'confirmed' row has 'venue', others null (constraint: `check (state <> 'confirmed' or confirmed_by is not null)`, b08_06 line 34) | fix1 "leaves out failed, sending, opted-out and self routes" |

Tests run and result:
- pnpm install --frozen-lockfile: pass (build scripts ignored notice only).
- pnpm --filter @tonightly/api test: NOT RUN TO A RESULT. "Container supabase_db_tonightly is not running" (no Docker in this cloud container), so the DB-backed suite cannot start. I could not see the fix1 test go green.
- pnpm --filter @tonightly/api typecheck: fails on missing workspace packages @tonightly/huddle-engine and @tonightly/geo (not built here, other modules); 0 errors in modules/venues.
- apps/web typecheck: not run (no web file changed).
Self-check against the brief:
- Each blocker/major has a fix and a test: there were 0 blockers and 1 major; fixed in the test. Verified by reading the constraint, not by running it.
- No file outside the list changed: git diff --stat shows only the venues test file and the hand-over.
- Hand-over says finished and is pushed.
Known limits: the fix is unverified by a run. The reviewer should run the venue suite on a database (the reviewer reported the other 5 fix1 tests pass and this one fails only on the constraint).
What is left or risky: minors 2-4 and lows 5-8 of the review were left alone on purpose (minor 3 and 4 are real behaviour gaps; the orchestrator may want a later round).

## Founder said
nothing
