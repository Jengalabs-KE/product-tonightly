Status: finished
Model and effort I ran as: sonnet, medium
What I did: Removed the conflict markers in cost-map.ts and 001_coverage_test.sql, keeping both sides' entries once each.
In cost-map.ts: trends/guard.py (HEAD) and categorise.py (main) are both listed.
In the SQL test: the six discovery_trend_* tables (HEAD) and plan_album_photos (main) are both in the service-only list.
Files changed: services/agents/src/guardrails/cost-map.ts, supabase/tests/001_coverage_test.sql, .handover/pdigfx-resolve.md
Wiring files touched: none
Tests run and result:
- `pnpm exec vitest run test/cost-map.test.ts` (services/agents): 1 failed, 53 passed (54). The one failure is the known tiktok_trends_client.py line.
- `pnpm exec tsc --noEmit` (services/agents): pass, no output.
- SQL coverage test: not run. It needs the test database, which is not available in this cloud session.
Self-check against the brief:
- No conflict marker left: `git grep -nE '^(<<<<<<<|>>>>>>>) '` printed nothing.
- Both sides kept once each: I kept every line from HEAD and from origin/main in both files and only removed the markers. I checked this by reading the diff, not with a script.
- cost-map.test.ts passes apart from the known tiktok line; tsc is clean.
Known limits: The SQL file has no `plan(N)` line in the region I changed. The list is checked with set_eq, which is one test, so the test count does not change. I did not run the SQL test.
What is left or risky: The tiktok_trends_client.py line in cost-map is fixed by a separate task, as the brief says. The SQL test should be run on the server where Docker is.

## Founder said
nothing
