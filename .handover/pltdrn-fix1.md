Status: finished
Model and effort I ran as: sonnet, medium
What I did: Confirmed the cause in the code. `ApiWalk.fire` now runs the worker until this Plan's due timers are fired and none of its jobs is queued and due (capped; fails naming timer and Plan).
Added `drain.test.ts` (230 older timers + 130 older jobs of throwaway Plans; K1/K2 walk; never-fires case). Written, not run.
Files changed: apps/api/test/scenarios/driver.ts, apps/api/test/scenarios/drain.test.ts (new), .handover/pltdrn-fix1.md. No migration. sc-19.test.ts unchanged (no check needed to follow).
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/api typecheck`: exits non-zero on main as well in this cloud checkout: other files fail because workspace packages are not built here ("Cannot find module '@tonightly/huddle-engine'", '@tonightly/geo', services/notify types). Filtered to my files (`grep test/scenarios/(driver|drain)`): zero errors.
- `pnpm exec eslint test/scenarios/driver.ts test/scenarios/drain.test.ts` (from apps/api): pass, no output.
- No database-free unit test covers these files.
Not run, needs the database (each wrapped in `timeout 900` with `TEST_DB_REUSE=1 TEST_DATABASE_URL=<test db>`):
- `pnpm --filter @tonightly/api exec vitest run test/scenarios/drain.test.ts test/scenarios/sc-19.test.ts`
- `sc-19.test.ts` 5 times in a row on the reused database
- `pnpm --filter @tonightly/api exec vitest run test/scenarios` (same `it.fails` count as main)
- `drain.test.ts` against the old driver (`git stash` driver.ts change / checkout base driver.ts): first test must fail there
Self-check against the brief:
- Cause (Step 2): `worker.ts:55-61` sweepTimers `order by due_at limit 100` (default `limit = 100`, line 141 calls it once); `worker.ts:132,143` tick runs at most `maxJobs = 50` jobs; `claim` (line 95) orders `priority, run_at, id`, oldest first. Old `driver.ts` fire called `env.worker.tick()` exactly once. So with over 100 older due timers or over 50 older jobs, this Plan's K1/K2 is not reached in that tick. Same fix shape as `wiring2.test.ts:109-115`.
- K1/K2 act behind a backlog: `drain.test.ts` test 1 (not run). Loop `tickUntilQuiet` in driver.ts.
- Never fires: `drain.test.ts` test 2 uses a no-op worker; `fire` throws "timer K1 of plan <id> did not run in N worker passes ..." (not run).
- Cap bound, from code: cap = ceil(dueTimers/100) + ceil((queuedDueJobs + dueTimers)/50) + 2, counted before the first pass (timers are swept 100 per tick, jobs run 50 per tick, each timer adds at most one job), so the loop is finite and cannot hang.
- No other Plan's rows changed: the driver's new code only runs `select` (waiting, counts) and the worker tick; the only update/delete statements in the driver remain filtered by this Plan's id (`advanceTo`, unchanged). The test inserts only its own throwaway rows.
- Typecheck/lint: see above (typecheck limit noted).
- SC-19 5 runs, whole-scenario run: not run, needs the database.
Known limits: Unrun tests; the throwaway rows in `drain.test.ts` stay in the reused database (plan.nudge jobs/timers for random ids; the worker marks them done). `plan.nudge` on an unknown Plan may retry; retries have a future `run_at` so they do not count as due. Typecheck gate is red on unbuilt workspace packages (not from this change). The test inserts timer kind `plan_nudge`, which the table's check list allows.
What is left or risky: nothing outside my paths. Other drivers (`apps/api/test/helpers.ts` and others that call `worker.tick()` once to reach one Plan) were not changed: out of bounds for this part.

## Founder said
nothing
