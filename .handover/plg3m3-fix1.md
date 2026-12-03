Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added the `repeatDraft` route (GET /plans/:planId/repeat) with its handler. Locked the source Plan row on create and refuse a second live repeat with 409 and the live Plan's id. Added database contract tests for both (written, not run) and a route-table check.

Findings:
- Major 1 (tests never ran): STILL OPEN. NOT RUN: no database in this session. The Docker daemon is not running (no /var/run/docker.sock, so `db-start.sh` and `test-db.sh` cannot work). The local Postgres 16 has no postgis or vector extension, and the migrations need both, so a native database cannot be built. `vitest run test/contract/plans-repeat.test.ts` stops at once (no database). A server run (jenga-cloud, where Docker is) is needed. No test was weakened or skipped.
- Major 2 (no route): fixed. `repeatDraft` is in the contracts route table (access user, params PlanParams, response RepeatDraft, limit read). Handler in plans/routes.ts: `deps.db.service(user.userId, (tx) => buildRepeatDraft(tx, params.planId, user.userId))`. New cases in plans-repeat.test.ts: member gets the draft (organiser and a friend), stranger 404, unknown plan 404, live plan 409. New case in route-table.test.ts: the route is in the contract and mounted (this one ran and passed). The database cases are NOT RUN.
- Major 3 (two repeats at once): fixed in code, test written but NOT RUN. `loadSource` takes `for update of p` on the source row when called from create (via `applyRepeat`). After the lock, a separate query looks for a plan with `repeat_of_plan_id = source.id` whose status is not happened/cancelled/expired; if found, 409 `conflict` with `issues: [{ path: "livePlanId", message: <id> }]`. Tests: sequential second repeat 409 and the id (checked through the service layer); both members at the same time with `Promise.allSettled` (one wins, one 409, one row); repeat again after the earlier repeat ended as happened, cancelled and expired. `buildRepeatDraft` (the draft route) takes no lock because it only reads, but it does refuse with the same 409 and live id when a live repeat exists, so the app opens that plan instead of filling a create screen that would be refused.

Files changed: apps/api/src/modules/plans/repeat.ts, apps/api/src/modules/plans/routes.ts, packages/contracts/src/routes.ts, apps/api/test/contract/plans-repeat.test.ts, apps/api/test/route-table.test.ts, .handover/plg3m3-fix1.md
Wiring files touched: packages/contracts/src/routes.ts (new route). apps/api/src/lib/errors.ts not changed: `ApiError` already carries `issues`.

Tests run and result:
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-repeat-time.test.ts test/route-table.test.ts test/coverage.test.ts`: pass. "Test Files  3 passed (3) / Tests  23 passed (23)"
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. "Test Files  3 passed (3) / Tests  18 passed (18)"
- `pnpm --filter @tonightly/api exec vitest run test/contract/plans-repeat.test.ts`: NOT RUN (no database, see Major 1).
- `pnpm --filter @tonightly/api --filter @tonightly/contracts typecheck`: pass (after building geo and huddle-engine with tsc -p tsconfig.build.json; contracts has no build config).
- eslint on the changed source and test files: clean.

Self-check against the brief:
- Member fetches the draft over the route, stranger 404, live plan refused: code done; route-table test passes; the plans-repeat.test.ts cases are NOT RUN.
- Second repeat while the first is live gets 409 with the live plan's id, also at once: code done; test written; NOT RUN.
- After the earlier repeat is over the plan can be repeated again: code done; test written (all three end states); NOT RUN.
- plans-repeat.test.ts count line: NOT RUN, reason above.
- Hand-over finished and pushed: yes.

Known limits:
- The database tests have still never run. The new SQL (`for update of p`, `status <> all($1)`) is unchecked against a real database. The `status <> all(${array})` binding in the postgres driver is the part I would look at first if it fails.
- The live plan's id travels in `issues[0]` (path `livePlanId`). The typed client (`packages/contracts/src/client.ts`, `ApiCallError`) drops `issues`, so the app cannot read the id through it yet.

What is left or risky:
- A server run is needed: `bash apps/api/scripts/test-db.sh`, then `timeout 900 pnpm --filter @tonightly/api exec vitest run test/contract/plans-repeat.test.ts`. Fix any failure.
- Needs a file outside my list: `packages/contracts/src/client.ts`. Change: add an optional `issues` field to `ApiCallError` and pass `e.issues` from the error body at line 69, so the app can read `livePlanId` from a 409.
- The concurrency test relies on the plan row lock being held until the create transaction commits (create runs applyRepeat and the insert in one `deps.db.service` transaction). I read that code but could not run it.

## Founder said
nothing
