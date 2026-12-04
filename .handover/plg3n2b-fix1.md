Status: finished
Model and effort I ran as: sonnet, medium
What I did: Votes (member route, guest vote and pick) and new places (`createPitch` on a loop Plan) now queue `plan.check_lock`; notices run through the worker. T3 is one prompt (`early_agree` and `everyone_voted` share one check, `cutoff` stays apart). Simple mode with no head count and a friend still invited raises no prompt. Places held by the 30-minute window go out from a delayed job under its own key.
Files changed: apps/api/src/modules/votes/routes.ts, apps/api/src/modules/guests/routes.ts, apps/api/src/modules/pitches/routes.ts, apps/api/src/modules/plans/notices.ts, apps/api/test/contract/plans-notices.test.ts, .handover/plg3n2b-fix1.md
Wiring files touched: votes/routes.ts, guests/routes.ts, pitches/routes.ts (one `queueLockCheck` call each). plans/routes.ts, loop.ts, timers.ts, worker/handlers.ts: none.
Tests run and result (local Postgres 16 + PostGIS 3.4 + pgvector 0.8.0, port 54422, 59 migrations applied; nothing of it committed):
- Before the fix (base code): sc-01 `Tests 2 failed | 4 passed (6)`, both with `expected [] to deeply equal [ Array(1) ]`. Reproduced.
- `cd apps/api; TEST_DB_REUSE=1 npx vitest run test/contract/plans-notices.test.ts test/scenarios/sc-01.test.ts test/scenarios/sc-05.test.ts`: pass. `Test Files 3 passed (3) / Tests 46 passed | 1 expected fail (47)`.
- `TEST_DB_REUSE=1 npx vitest run test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans-timers.test.ts test/route-table.test.ts test/contract/plans-guests.test.ts test/contract/plans-fork.test.ts`: pass. `Test Files 6 passed (6) / Tests 90 passed (90)`.
- `TEST_DB_REUSE=1 npx vitest run test/guests test/contract/plans-card.test.ts test/contract/plans-repeat.test.ts test/contract/plan-rules.test.ts test/scenarios test/fix1-wire.test.ts`: pass on the second run. `Test Files 14 passed (14) / Tests 122 passed | 12 expected fail (134)`. On the first run `plan-rules.test.ts > a Plan where nothing could win can be opened again` failed once (`No decision yet.`); it passes alone (23/23) and passed on the rerun, so I read it as a clash between test files that share the database, not as a result of this change (that test is a v1 Plan and no changed path touches it).
- notify `NOTIFY_DB_REUSE=1 NOTIFY_DB=1 npx vitest run --config vitest.db.config.ts test/db/plan-checkin.test.ts`: pass. `Test Files 1 passed (1) / Tests 2 passed (2)`.
- `pnpm --filter @tonightly/api typecheck` (run in apps/api): pass. `lint` (eslint .): pass, no output.
Self-check against the brief:
- Vote through member route and guest vote/pick queue `plan.check_lock`; after `env.worker.tick()` the organiser has the prompt: done (sc-01 K5 and everyone-voted cases, plans-notices T3 test; the notices API tests now cast votes through the routes and run the worker).
- Simple mode, no head count, organiser plus one friend in, others invited: no prompt, same or different place: done (new test in plans-notices.test.ts).
- Past K5 then everyone voted: one prompt; cutoff can still be sent once: done (new test).
- Places added after everyone voted: one grouped notice, no later vote: done (new test).
- Place added inside the 30-minute window: told when the window ends, no vote: done (new test; checks the delayed job and its key).
- Every command pasted with counts: done (above).
Known limits:
- Step 4 as worded ("Simple mode, head count null: no prompt at all") would break the two SC-1 tests that must pass: head count is null by default and means "everyone who is in", and those tests have all five in. So I read it as: Simple mode, no head count, and at least one member still `invited` (not answered). Then neither `everyone_voted` nor `early_agree` fires. Once everyone has answered, they fire as before. Guests who have not answered are not counted in that check (only members).
- The delayed job runs at the end of the window plus one second. If a place is added after that, the immediate check sends it.
What is left or risky:
- Nilay's call: whether K5's "more than half" may fire in Simple mode before a head count is set while friends are still invited. Now it waits (the safe reading).
- Minors 6 to 8 of the review are not done (not in this part).
Blocked on (only if blocked): n/a

## Founder said
nothing
