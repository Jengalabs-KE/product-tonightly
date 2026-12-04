Round: 1
Findings: 14
Blockers: 0
Majors: 1

DRAFT (pushed before the test run, as the brief asks). The test results and the final counts follow.

Part: plg3m3 (repeat a plan, "same as last time", presets, weekly prompt K23). Reviewed `git diff origin/main...origin/oracle/plg3m3` (tip e35c3567, merge base 77790df9) against `plan/G3-PARTS.md` section 14 (on `oracle/g3split`), `plan/12-group-loop-build-out.md` (T15, K23, row 689), the build, fix1 and rev1 hand-overs, and the earlier report (`git log -p -- .review/plg3m3-r1.md`, commit 4dea3b8a).

## Old majors

1. Contract tests never ran: STILL OPEN at the time of this draft. This session started the Docker daemon and the local Supabase stack, so the file is being run now.
2. No route for "same as last time": FIXED. `packages/contracts/src/routes.ts:158` adds `repeatDraft` (GET /plans/:planId/repeat, access user, limit read, response RepeatDraft); handler at `apps/api/src/modules/plans/routes.ts:160` calls `buildRepeatDraft` as the caller. The route-table case is at `apps/api/test/route-table.test.ts:34`.
3. Two repeats at once: FIXED in code (test result to follow). `repeat.ts:133` takes `for update of p` on the source row only on the create path (`repeat.ts:225`, `lock: true`), and `createLoopPlan` runs `applyRepeat` and the insert in one `deps.db.service` transaction (`routes.ts:528` and `:557`), so the lock holds until the new row commits. Transactions run at READ COMMITTED (`lib/db.ts` sets no isolation level), so the waiting call's next statement (`repeat.ts:139`) takes a fresh snapshot and sees the committed repeat. `status` is `text`, and postgres.js sends the array as an untyped parameter, which Postgres reads as `text[]`.

## Findings (draft)

1. [major] apps/api/test/contract/plans-repeat.test.ts:1 Old major 1, still open until the run below. Fix: run it and fix what fails.
2. [minor] packages/contracts/src/client.ts:69 The typed client drops `issues`, so the app cannot read `livePlanId` from the 409. Fix: carry `issues` on `ApiCallError`.
3. [minor] apps/api/src/modules/plans/routes.ts:1 Main has moved: `git merge-tree origin/main origin/oracle/plg3m3` gives a content conflict in this file (plg3d's `createLoopPlan(…, concierge)` and `tillyPickHandlers`). Fix: merge main and keep both.
(further findings being written)

Tests: running
Verdict: fix needed
