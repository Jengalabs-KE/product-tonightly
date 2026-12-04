Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Resolved the one conflict block in rights.test.ts (both sets kept, one loop allowing actions, trending and collection functions).
Set the pgTAP recurring-job count in 015_b09_api_test.sql from 5 to 6 after reading every insert into job_schedules.
Files changed: apps/admin/test/db/rights.test.ts, supabase/tests/015_b09_api_test.sql, .handover/pltrend-fix2.md
Wiring files touched: none
Tests run and result:
- git grep -nE "^(<<<<<<<|=======$|>>>>>>>)": prints nothing (pass)
- pnpm --filter @tonightly/admin typecheck: pass (tsc --noEmit, exit 0)
- pnpm --filter @tonightly/admin lint: pass (eslint ., no output)
- vitest --project db test/db/rights.test.ts: pending (server) (no Postgres or Docker here)
- pgTAP 015_b09_api_test.sql: pending (server); expected count is 6 (the file uses no_plan(), so no plan number to change)
Self-check against the brief:
- No marker left: git grep prints nothing.
- rights.test.ts: service is true for actionFns, trendingFns or collectionFns; the trending-exist and collection all-or-none checks after the block are unchanged. Typecheck passes; db run pending.
- pgTAP count: non-notify rows in job_schedules are retention_sweep, overdue_promises, storage_deletions, auth_cleanup, queue_cleanup (20261130110000_b09_01_api.sql) and trending_hourly (20261206160000_pltrend_02_trending_schedule.sql) = 6. A search of all of supabase/migrations found no other insert or delete on job_schedules; b24_01_notify inserts only notify_* rows (left out by the query); b22_01_whatsapp adds none.
- No migration changed: nothing under supabase/migrations was edited.
- Hand-over pushed.
Known limits: db tests not run here; pnpm install printed an ignored-build-scripts warning for esbuild, but typecheck and lint ran fine.
What is left or risky: run rights.test.ts and 015_b09_api_test.sql on the server.

## Founder said
nothing
