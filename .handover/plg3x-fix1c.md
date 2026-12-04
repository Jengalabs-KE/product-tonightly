Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Merged origin/main into the branch (merge commit 258b625). The four conflicts were all "both sides add", so both sides are kept. Fixed `movedPlan` so it moves the 3 seeded places into the new city. Made the "no hold / released" test check for no `cutoff` prompt, because the fix exposed a lone-organiser `everyone_voted` prompt it used to hide.
Files changed: apps/api/src/modules/plans/loop.ts (conflict regions only), apps/api/src/modules/plans/routes.ts (conflict regions only), packages/contracts/src/plans.ts (conflict regions only), packages/contracts/src/routes.ts (conflict regions only), apps/api/test/contract/plans-booking-side.test.ts, .handover/plg3x-fix1c.md, plus whatever origin/main brought in unchanged. No migration.
Wiring files touched: none

Tests run and result:
- Database: local Postgres 16 on 127.0.0.1:5432, database tonightly_api_test (PostGIS from apt, pgvector 0.8.0 from the PGXN zip, stand-ins for auth, storage, realtime, vault, all 63 migrations in order). A hand-made stand-in, not the real Supabase stack.
- `TEST_DB_REUSE=1 TEST_DATABASE_URL=... pnpm exec vitest run test/contract/plans-booking-side.test.ts test/contract/plans-lifecycle.test.ts test/contract/bookings-self.test.ts test/contract/plans.test.ts`: pass. `Test Files  4 passed (4)`, `Tests  83 passed (83)`.
- Before the fix, on the merged tree, `plans-booking-side.test.ts`: `Tests  1 failed | 28 passed (29)`. The failing test was "no hold, or a released one", not the two the check named.
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (after building @tonightly/geo and @tonightly/huddle-engine; turbo does not run on this box, so I ran their builds with pnpm).
- `git merge-tree --write-tree origin/main HEAD`: prints tree 2eb4099dc122780e7da4140c521e4edc40ee5da9, exit 0, no conflict.
- Not run: the real Supabase stack (jenga-cloud), the full suite.

Self-check against the brief:
- The 4 new K8 tests pass: yes, 29 of 29 in the file pass after the fix.
- "The 2 that failed failed before the fix": NOT reproduced here. On my database the two tests at lines 327 and 346 already passed before the fix. The one that failed was the third K8 test (see below). The two may depend on the database (city limits) or the clock. I applied the fix the check described anyway.
- Merge: merge-tree is clean (output above). In the four merge-only files the diff against origin/main is only the branch's added lines (97 added, 7 changed: the `slots` map line and the cancelPlan response type, where main's version is kept and the branch's lines are added beside it). I made no edit there outside the conflict regions.
- Other three contract files pass; typecheck clean.

Known limits:
- The pre-push trailer check prints 75 commits. They are main's own commits that the required merge brought in; every commit I made (first-parent: 17ec216, 258b625, d33cf6c, e3df757, and this hand-over's follow-up) carries the Part-Token line.
- The test-file change in the third K8 test goes beyond the one line the check named. With the places moved, a lone organiser who has voted gets an `everyone_voted` lock prompt, so "zero prompts" no longer held; it only held before because nothing passed. The test now asserts no `cutoff` prompt, which is what it is about. Please look at this.
- The before-fix failures could not be shown on my database (see above).
- The database is a stand-in; the check before acceptance on the real stack is still open.

What is left or risky: the run on the real Supabase stack on jenga-cloud.

## Founder said
nothing
