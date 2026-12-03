Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved the six conflict blocks (3 in routes.ts, 3 in bookings-self.test.ts), keeping HEAD's reviewed check-in code each time.
Main's side held nothing newer: it was the older form of the same lines, so nothing needed merging in.
Confirmed bookings-self-checkin.test.ts is present and memberPlan(..., true) still calls lockPlanRow(tx, planId, true).
Files changed: apps/api/src/modules/bookings/self/routes.ts, apps/api/test/contract/bookings-self.test.ts, .handover/plself2-fixm.md
Wiring files touched: none
Tests run and result:
- git grep for markers: prints nothing (pass)
- pnpm install --frozen-lockfile --config.strict-dep-builds=false: pass (Done in 8.2s)
- pnpm --filter "@tonightly/api^..." build: pass (huddle-engine, geo Done)
- pnpm --filter @tonightly/api typecheck: pass (tsc --noEmit, no errors)
- pnpm --filter @tonightly/api lint: pass (eslint ., no errors)
- vitest (bookings-self, bookings-self-checkin, approvals-standing): NOT RUN. test-db.sh says "Container supabase_db_tonightly is not running"; `docker ps` fails: no Docker daemon in this box.
Self-check against the brief:
- No marker left: git grep printed nothing.
- Check-in refusals and normal/unanswered check-in: code kept as reviewed (member In, plan not closed, window -60 min to +4 h, shared `unanswered` rule). Not proved by test run here (see DB TESTS NOT RUN).
- Older self-booking tests: test file resolved with HEAD's "move table time to now" lines; not run.
- Typecheck and lint: pass.
- Hand-over pushed.
Known limits: DB tests not run.
What is left or risky:
DB TESTS NOT RUN. The merge seat must run bookings-self.test.ts, bookings-self-checkin.test.ts and approvals-standing.test.ts where Docker and Postgres with PostGIS and pgvector are available. Do not count them as passed.
Blocked on (only if blocked): n/a

## Founder said
nothing
