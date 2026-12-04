# Hand-over: plplace rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/plplace-rev1-a1-dvzfbq

What I did: reviewed `oracle/plplace` (head 6e7c0200) against `main` (from 8703724f). Report: `.review/plplace-r1.md`.

Result: 5 findings, 0 blockers, 2 majors, 2 minors, 1 low. Tests: pass. Verdict: fix needed.
- Major: `openAt` now reaches the search and leaves out every place with unknown hours, so Tilly pick and Tilly picks
  drop most bulk-filled places (the engine and the ranking README treat unknown hours as flagged, not failed). Shown on
  the local database.
- Major: `ask/suggest.ts` wider-search picks have no area or price, so the "at most 2 per area" rule and the area in
  the pick reason do not apply to them; this branch now really runs.
- Minor: an approved member who is `out` gets a 500 from Tilly picks (ranking SQL 42501, unmapped).
- Minor: no tests for `planId`, city, categories, tags, or a limit test that fails without the fix.
- Low: the test's unique word can be shorter than meant.

Round 1 was earned: the brief had "Done when" with a test per case, the builder pasted counts, and the self-check with
limits is there. The builder's counts match what ran here.

Tests run (from `apps/api`, on the branch as it is, each under `timeout 900`, about 90 seconds in all):
- `npx vitest run --config src/modules/ask/vitest.config.ts`: `Test Files  4 passed (4)`, `Tests  52 passed (52)`
- `npx vitest run test/contract/plans-lifecycle.test.ts`: `Test Files  1 passed (1)`, `Tests  22 passed (22)`
- `npx vitest run test/scenarios`: `Test Files  7 passed (7)`, `Tests  27 passed | 15 expected fail (42)`
No GitHub Actions. Typecheck and lint not rerun (not in the targeted set).

How the database ran on the cloud machine (for the next session):
- Started the Docker daemon, created `supabase_network_tonightly` with the 127.0.0.1 bind by hand (the script's
  network check failed on a missing network), then `bash scripts/db-start.sh -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor,postgrest,kong,postgres-meta`.
- `pnpm install --frozen-lockfile --prefer-offline` (ends with "ignored build scripts" for esbuild and sharp; no tracked
  file changed), then `pnpm -r --filter='@tonightly/api^...' run build` (turbo could not spawn here).
- `test-db.sh`'s normal path failed here (copying the auth schema: `schema "private" does not exist`), so I used
  `TEST_DB_FROM_TEMPLATE=1` after stopping the auth, storage and realtime containers I had started.
- This machine has an unrelated `TEST_DATABASE_URL` in its environment (port 5432); every run set
  `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/<db>` itself.

Files changed: `.review/plplace-r1.md`, `.handover/plplace-rev1.md`. No code changed (report only).

## Founder said

Nothing was said in this session.
