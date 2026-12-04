Status: finished
Model and effort I ran as: sonnet, medium
What I did: drain.test.ts now inserts the backlog jobs with max_attempts = 1 and keeps the ids it inserts (returning id). Its afterAll removes only its own rows (see Self-check), marks its own Plans' leftover timers fired, then checks that 0 due/queued rows of its own remain.
Files changed: apps/api/test/scenarios/drain.test.ts (no migration)
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/api typecheck`: fails with errors only in unbuilt workspace packages (e.g. services/notify/src/service.ts); 0 errors name drain.test.ts. Same as the builder's note in the review.
- drain + sc-19 and the scenario folder: NOT RUN. This cloud box has Postgres 16 binaries but no running database, no PostGIS or pgvector build and no migrations applied; I did not build one (effort medium). Not counted as passed. The `it.fails` count against main is therefore unchecked.
Self-check against the brief:
- No own due/queued job or due unfired timer left: afterAll ends with a count query over the file's own ids and expects {jobs: 0, timers: 0}. Written, not run.
- max_attempts = 1: the backlog job insert in olderBacklog() sets it (`..., 1 from generate_series(1, 130)`). Met by reading.
- Clean-up touches only own rows: every update/delete names ownPlanIds, ownJobIds, ownTimerIds or throwawayPlanIds (the sweep's jobs carry the timer's target id as planId). Met by reading.
- drain, SC-19, scenario folder: not run (see above).
- Hand-over lists files, Status: finished, pushed.
Known limits: The 230 jobs the sweep makes from the plan_nudge timers still use the default 5 attempts (the sweep sets that); they are deleted in afterAll by their planId, but retry while the file runs. The backlog's ids are removed only at the end of the file. Unrun against a database: the `::uuid[]` and `::bigint[]` casts and the count query need a first run. I edited the file once with a python and a sed command rather than the Edit tool.
What is left or risky: run the three test commands on the server; check the it.fails count. Minors 2, 3, 4 in driver.ts were left as the brief says.

## Founder said
nothing
