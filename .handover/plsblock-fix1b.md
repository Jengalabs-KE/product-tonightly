Status: finished
Model and effort I ran as: sonnet, medium
What I did: Renamed both plsblock migrations to versions after main's newest (20261206121200), SQL unchanged.
Corrected the four test mistakes (a) to (d) found by rev3. Built a stand-in Postgres 16 and ran the tests on the branch set and the merged set.
Findings: blocker 1: fixed (versions 20261206130000 and 20261206130100, no clash). major 2: fixed (all test failures were in the tests; no product change needed; the staff-queue and one-report-per-person checks now run and pass).
Files changed:
- supabase/migrations/20261205140000_plsblock_01_comment_blocks.sql -> 20261206130000_plsblock_01_comment_blocks.sql (git mv)
- supabase/migrations/20261205150000_plsblock_02_plan_messages.sql -> 20261206130100_plsblock_02_plan_messages.sql (git mv)
- apps/api/test/contract/plsblock.test.ts
- supabase/tests/plsblock_02_plan_messages_test.sql
- .handover/plsblock-fix1b.md
Wiring files touched: the two migration files (renamed only). routes.ts comments name "plsblock_01"/"plsblock_02", not a version, so they were left alone.
Tests run and result:
- Version check: main's newest `20261206121200`; plsblock files `20261206130000` (01) and `20261206130100` (02); no version shared with main, no duplicate versions in the branch listing (both `comm` and `uniq -d` printed nothing).
- Branch set applied to a fresh stand-in database: `applied 50 files`.
- Merged set (main's migrations + the two plsblock files, in a temp folder outside the repo): `applied 54 files`; no two files share a version.
- pgTAP plsblock_01 on branch set: 11 ok, 0 not ok (`1..11`). On merged set: 11 ok.
- pgTAP plsblock_02 on branch set: 10 ok, 0 not ok (`1..10`). On merged set: 10 ok. (Test files and fixture are the branch's, run against the merged schema.)
- `pnpm --filter @tonightly/api typecheck`: pass. `pnpm --filter @tonightly/api lint`: pass.
- vitest in apps/api (`TEST_DB_REUSE=1`): `Test Files 3 passed (3)`, `Tests 31 passed (31)` for plsblock.test.ts + route-table + coverage; plsblock.test.ts alone: `Tests 20 passed (20)`.
Self-check against the brief:
- Versions: listings compared above; both after main's newest, 01 before 02.
- Merged set applies cleanly: 54 of 54 files applied in file order.
- plsblock.test.ts all 20 pass, including each Report button stored and on the staff queue, one open report per person, 404 missing/hidden, 401 signed out.
- Safety report: now expects `firstLookBy` null and `dueBy` 23 to 24.1 hours ahead (24-hour due time, by design in services/trust/src/moderation.ts).
- pgTAP 11 and 10 pass on both sets.
- No test removed, skipped or loosened. Diff: (a) `due_by`/`first_look_by` read as `dueBy`/`firstLookBy`; (b) removed the `is_claimed` update; (c) safety case checks null first-look and a 24-hour due time instead of a first-look time; (d) plan_messages counts 4 -> 5 for dave and alice (fixture adds one Bob message), bob's own 1 -> 2, and the first count only counts rows whose body starts with "Test ". The safety check is stricter than before on due time.
Known limits: The stand-in is local Postgres 16 with PostGIS, pgvector 0.8.0 (source build), pgTAP and stubbed auth, storage, realtime and vault schemas, not the real Supabase image. A pass here is strong evidence, not the final word.
What is left or risky:
- Run the plsblock pgTAP files and the API tests once on jenga-cloud against the real Supabase image (cloud containers cannot pull it).
- `TRACKER.md` line 172 still names the old versions 20261205140000 and 20261205150000; it is outside my allowed files. Change needed: replace them with 20261206130000 and 20261206130100.
- A database that already holds main's migrations gets these two files as newer versions, so a normal `db push` works.
Blocked on: nothing

## Founder said
nothing
