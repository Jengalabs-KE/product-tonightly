Status: finished (code done; database tests NOT run, they must pass before this fix is accepted)
Model and effort I ran as: sonnet, medium
What I did: One migration with two triggers (plan_members after delete; users before delete) cancels a leaving collector's open Square up and clears the number, plus a one-time clean-up of stuck rows. `current()` in routes.ts skips rows with a null collector so getSquareUp answers 200 with null. Six tests added to the Square up block of wiring2.
Files changed: supabase/migrations/20261208090000_plpayfx_01_squareup_collector_leaves.sql (new); apps/api/src/modules/squareup/routes.ts; apps/api/test/contract/wiring2.test.ts; .handover/plpayfx-fix1.md
Wiring files touched: the new migration
Tests run and result:
- database tests NOT run: `pnpm db:start` failed: "failed to connect to the docker API at unix:///var/run/docker.sock ... no such file or directory" (no Docker daemon in this cloud session).
  Run on the server: `pnpm install --frozen-lockfile`, `pnpm db:start`, `pnpm --filter ./apps/api exec vitest run test/contract/wiring2.test.ts`. Must pass before acceptance.
- `pnpm --filter ./apps/api lint`: pass (eslint, no output).
- `pnpm --filter ./apps/api typecheck`: fails on the base with errors in files I did not touch (src/modules/plans/routes.ts(589,35) TS2345; packages/ranking/src/client.ts cannot find '@tonightly/geo'). No errors in squareup or wiring2.
Self-check against the brief:
- Collector leaves / removed / account deleted / deleted collector settled / new Square up after / payer leaves: each has a wiring2 test ("collector leaves", "collector removed by the organiser", "collector deletes account", "deleted collector, settled", "new Square up after the collector leaves", "payer leaves"). Written to the brief but NOT run here, so unverified.
- Stuck rows: cleaned by the migration's last two statements; shown by reading only, no test (listed under known limits).
- Hand-over pushed.
Known limits:
- No test for the one-time clean-up statements; checked by reading only.
- A Square up created at the same moment its creator is removed: the insert may land after the trigger ran, and that row would stay open until the next leave. Not covered.
- The removeMember test calls the API route with the organiser; if removeMember refuses for another reason in the test setup, adjust the test.
What is left or risky: Run the database tests on the server (above). Typecheck failures on the base (plans/routes.ts line 589, ranking/geo import) are not mine. The trigger functions are in schema `private` with execute revoked; supabase/tests/001_coverage_test.sql was not run against them.

## Founder said
nothing
