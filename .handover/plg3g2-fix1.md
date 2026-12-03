Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the reviewed build, then fixed the four majors: a claimed name counts as a light guest in the decision; a named guest cannot answer out (409); a link reset runs the unclaim for claimed names; a reset sets earlier light guests to invited and deletes their votes, Can'ts and slot answers.
Copy commit: 9b653af
Files changed: apps/api/src/modules/plans/loop.ts, apps/api/src/modules/guests/routes.ts, apps/api/src/modules/plans/guests-admin.ts, apps/api/test/guests/guest-rules.test.ts, apps/api/test/contract/plans-guests.test.ts (plus the nine files of the copy commit)
Wiring files touched: loop.ts (one query and one kind line); plans/routes.ts and the two contracts files only through the copy
Tests run and result:
- packages/contracts `npx vitest run`: pass, Test Files 2 passed (2), Tests 13 passed (13)
- apps/api `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`: pass, Test Files 3 passed (3), Tests 12 passed (12)
- apps/api `tsc --noEmit`, packages/contracts `tsc --noEmit`: clean. eslint on the changed api folders and on contracts src and test: clean.
- NOT RUN (no database here; Postgres is down and the Supabase schema is not set up): test/contract/plans-guests.test.ts, test/contract/plans-lifecycle.test.ts, test/guests/guest-routes.test.ts, test/guests/guest-rules.test.ts. The new tests in plans-guests.test.ts and guest-rules.test.ts have never run. I read the new SQL against `20261204130000_g2_01_group_loop.sql`: states, plan_cants columns and the token checks fit.
Self-check against the brief:
- Claimed name counts in the decision: loop.ts maps `kind = 'light' or claimed` to light_guest; unclaimed named stays named_guest. Test (DB, not run): two claimed names pick B against the organiser's A, and the lock picks B.
- Named guest answering out: 409 `conflict` in answerGuestPlan, stays in; light guest can still answer out. Test in guest-rules.test.ts (not run).
- Reset and claimed names: resetPlanLink calls unclaim for each claimed name (votes, Can'ts, slot answers deleted, state in). Test: first claimant votes, has a Can't and is out; after reset the row is in with nothing; the second claimant sees nothing picked (not run).
- Reset and light guests: all light guests become invited, with votes, Can'ts and slot answers deleted. Test: reset, rejoin by the new link, vote the same, and inCount and vote totals equal the figures before (not run).
- Copy commit sha named above. Tests run and not run named above.
Known limits: the four DB tests were written without running them (test first was not possible). The unclaimed-named exclusion has no new test; the engine is unchanged. The four fixes went into three commits (the two reset fixes share one) and the tests sit beside their fixes. I did not touch the minors.
What is left or risky: run the four DB test files on the server with Docker. The reset test uses a postgres.js sub-query fragment (`guest_id in (${old})`); if the DB run objects, replace it with a subselect string.

## Founder said
nothing
