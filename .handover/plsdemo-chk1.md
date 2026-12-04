# Hand-over: plsdemo-chk1, attempt 1

Status: finished

Model: opus, effort: high.

What I did: a targeted check of fix1b (271051e2, 7753ad3d; merged in bf089a48) against review round 1 (`.review/plsdemo-r1.md` on origin/oracle/plsdemo-rev1-mac, f9466e01). I fixed nothing. Report: `.review/plsdemo-c1.md`.

Result: Check 5, Fixed 1, Still open 4, Tests: pass.
- The major (duplicate version 20261207130000): fixed. 20261209120000 is on no ref but oracle/plsdemo (1072 refs scanned). Nothing live names the old file; only earlier hand-overs do.
- pbp32b's 20261207130000_pbp32_trending_feed_tracking.sql is already on main (db796e59) and on origin/oracle/pbp32b; plsdemo now uses 20261209120000, so they no longer clash.
- pex25 is on main as 20261207122000_pex_25_city_pack.sql. plsdemo's two functions are text-identical to it, and no other migration on any branch redefines them, so plsdemo's later file overwrites nothing.
- The 2 minors and 2 lows: still open, left on purpose (fix1b's brief said not to touch them).
- fix1b changed only the rename and its own hand-over.
- Demo data stays on staging and test only: the seed guard is unchanged and its tests pass.
- No new problem found.

## Files changed
- .handover/plsdemo-chk1.md (new)
- .review/plsdemo-c1.md (new)

## Tests run (last lines)
- `TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/auth/reviewer-seed-guard.test.ts`: `Test Files  1 passed (1)`, `Tests  9 passed (9)`.
- `pnpm --filter @tonightly/api typecheck`: pass, `tsc --noEmit` with no errors.
- `pg_prove supabase/tests/city_bbox_overlap_test.sql`: `All tests successful.`, `Files=1, Tests=11`, `Result: PASS`.
- `TEST_DATABASE_URL=<own stand-in> TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/auth/reviewer-login.test.ts test/auth/reviewer-seed.test.ts`: `Test Files  2 passed (2)`, `Tests  38 passed (38)`.
- Nothing was left unrun.

Setup, all outside the repo, nothing committed:
- `pnpm install --frozen-lockfile` installed every package but ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), as fix1b saw. Then `pnpm --filter "@tonightly/api^..." build` (geo, huddle-engine).
- Stand-in database: Postgres 16 cluster in /var/lib/postgresql/plsdemo-chk1 on 127.0.0.1:54442, database `tonightly_plsdemo_test`. PostGIS 3.4 and pgTAP from apt; pgvector 0.8.0 built from the PGXN zip. Stand-ins for `auth`, `storage`, `realtime`, `vault` and the Supabase roles; then all 49 migrations in order. No preset `TEST_DATABASE_URL` existed, so none was used. I stopped the cluster at the end.

## Self-check against "Done when"
- Every round 1 finding has a line with evidence: yes, items 1-5 in the report.
- Each "Look for" item has an answer: yes, the "Look for, point by point" section, 1-4.
- Targeted tests ran, count lines pasted: yes, all four, none skipped.
- Report and hand-over pushed: yes, to claude/plsdemo-chk1-a1-jt0k8a.
- Hand-over lists every file changed and says `Status: finished`: yes.

## Known limits
- The database is a hand-made stand-in, not the real Supabase stack. The tables and migrations are the real ones; auth, storage, realtime and vault are minimal stand-ins.
- I checked no live, pilot or staging database. Staging records migrations by file name and deploys from main, which never had the old name, so no stale record is expected there.
- The branch scan is a snapshot of the refs at about 12:45 UTC on 4 Dec 2026.

## Founder said

nothing
