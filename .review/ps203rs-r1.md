# ps203rs review, round 1

Reviewer: a fresh session that did not write this code. Model: opus (claude-opus-5-5), effort: high.
Diff: `git diff 0d9fafc6...origin/oracle/ps203rs` (16 files, +2213, no deletions). Resolution: `git diff 97a5e141 origin/oracle/ps203rs`.
`origin/main` is still 0d9fafc6, so the review base is current.

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261209140300_ps203_place_kinds.sql:180 (with main's `20261209110000_ps2011_01_data_quality.sql:157`) Main's "Sources by area" view counts a place under every source that has a row in `place_field_values`. ps203's job writes its everyday and category moves there as `staff` rows. Once the job runs, the Data quality page shows a `staff` column covering every place the job moved (possibly thousands), though no person touched them. Fix: in `admin_quality_area_sources`, leave out the `staff` rows `place_kinds` wrote (the job stores them below confidence 1), or show them as "Plansy sorting". Add a line to the page's note.
2. [minor] apps/admin/test/db/harness.ts:80 Main added `ps2011Migrations()` so the admin DB tests bring their own migration. ps203 has no such entry, so `categories.test.ts` needs the ps203 migration already on the shared database. `db-unapply.sh` (and the "without b21" run of `b08-suite.sh`) drops every `private.admin_%` function. That now includes ps203's `private.admin_place_kind_set`, and `db-apply.sh` does not put it back. After an unapply and apply cycle, the `place_kinds` table and views remain but the staff action is gone. `categories.test.ts` then fails until someone re-runs the ps203 migration. The merge did not cause this (the drop loop was there before), but main's ps2011 entries show what is missing. Fix: add a `ps203Migrations()` step to `Db.open()` after ps2011, and add `*_ps203_*.sql` to `db-apply.sh`. Or say in the test header that `db-unapply.sh` removes the staff action.
3. [low] supabase/migrations/20261209140300_ps203_place_kinds.sql:1 Main brought `20261212090000_pp46_01_text_hold.sql`, which is dated after ps203's file. A database that already has pp46 will see ps203 as an out-of-order migration. `supabase migration up` and `db push` refuse such a migration without `--include-all`. The two migrations share no objects, so the order itself is harmless. Fix: note `--include-all` in the server gate's apply step, or rename the file to a time after 20261212090000.
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))

Yes. `.handover/ps203rs-build.md` has each "Done when" line with its test:
- No conflict markers: the `git grep` printed nothing.
- `placeKindQueue` and `placeKindCounts`: admin typecheck clean, and the admin unit run (which includes `categories.test.ts`) gave "Test Files 5 passed (5), Tests 62 passed (62)".
- `qualityOverview` and `handCheck`: the same typecheck, and the same run, which includes `quality.test.tsx`.
- Hand-over: `Status: finished`, and it was pushed (merged at 0f955dc).

The builder ran only the tests the diff touches and pasted the count lines; the brief asks for no full suite. The self-check against the brief is there. Its known limits are no `test:db` run and no browser check of the Categories or Quality pages.

## Look for 1: both conflict sides kept exactly

Yes, line for line, with nothing extra.
- `git diff cea534f2 origin/oracle/ps203rs -- apps/admin/src/server/data.ts` gives exactly one hunk. It matches main's own change, `git diff 9c124f40 0d9fafc6 -- apps/admin/src/server/data.ts`, line for line: `COVERAGE_COLS`, `HAND_CHECK_RUN_COLS`, `HAND_CHECK_ITEM_COLS`, `qualityOverview` and `handCheck`, all after `qualityByArea`.
- `git diff 0d9fafc6 origin/oracle/ps203rs -- apps/admin/src/server/data.ts` gives exactly one hunk. It matches ps203's own change, `git diff 9c124f40 cea534f2 -- ...`, line for line: the "Categories (ps203)" section, `PlaceKindQueueRow`, `placeKindQueue` and `placeKindCounts`, before "X10 Cost".
- The braces are balanced: `handCheck` gets back the closing `}` that the conflict marker had cut off. No import or export is lost or doubled. The file needed no new import.
- The merge commit 97a5e141 has the parents cea534f2 (ps203) and 0d9fafc6 (main).

## Look for 2: bugs

None in the resolution. Every line comes from one parent unchanged, and the typecheck shows that every caller still finds its export: the Categories page and the Quality page.

## Look for 3: tests

See "Tests run" below. The admin unit tests cover the change: `categories.test.ts` (page helpers) and `quality.test.tsx` (main's page), both on the merged `data.ts`.

## Look for 4: rules

- No `main` change: `origin/main` is 0d9fafc6, and the branch's diff from main is additions only (16 files, +2213, -0).
- No secrets, personal data or hard-coded machine paths in the resolution. The test fixtures use made-up names from `@tonightly/fixtures` and `.example.test` addresses.
- No workflow was touched.
- The build commits carry no AI credit line. Their author is "Jenga Labs". The merge message names the orchestrator's `claude/ps203rs-build-*` branch. The orchestrator chose that name; the builder did not.

## Look for 5: damage the merge may have done without a marker

- **Tree.** `git diff 0d9fafc6 origin/oracle/ps203rs` lists only ps203's 15 files plus the build hand-over, all additions. So none of main's 251 changed files was altered or lost.
- **`20261209140300_ps203_place_kinds.sql` order and contents.** It sorts after `ps13_going_out` (20261208170000), `ps2011_01_data_quality` (20261209110000) and `pdmus_music_charts` (20261209112000), and before main's `pp46_01_text_hold` (20261212090000; see finding 3). It creates only its own objects: `place_kinds`, `private.place_kind_*`, `private.place_kinds_keep_person`, `private.admin_place_kind_set`, `admin_place_kind_queue` and `admin_place_kind_counts`. None of main's migrations defines or changes any of these. The ps203 migration redefines none of main's functions or views: not `private.is_going_out`, the `ranking.*` functions, ps2011's views, tables and `admin_hand_check_*`, the music charts or `pp46_auto_notice_text`. Its grants touch only its own objects.
- **Meaning of "going out" and "everyday".** These agree. In main, `private.is_going_out` (ps13) means one of the ten categories, never `other`, and never a coworking or business centre. ps2011 counts `category <> 'other'` as going out and `other` as everyday. ps203's everyday kind moves a place to `other`, and its going-out kinds move a place out of `other` into one of the ten. Offices and coworking map to everyday. So a place ps203 sorts is shown or hidden the same way by ps13's feeds and search, and it is counted the same way by ps2011's tiles. The one side effect is the `staff` count in "Sources by area" (finding 1).
- **`db-apply.sh`, `db-unapply.sh`, `b08-suite.sh`, `test/db/harness.ts`.** Main added ps2011 to each. Nothing breaks without a ps203 entry, for these reasons:
  - b08-suite runs only `^[0-9].*_test.sql`, so `ps203_place_kinds_test.sql` is not in it, just as `ps2011_data_quality_test.sql` is not.
  - Its "without b21" run is rolled back.
  - The re-created `private.is_staff` is `create or replace` with the same signature, so ps203's views that call it survive.
  - The harness re-applies b21 and ps2011 inside a transaction, and neither touches ps203's objects.

  The gap is that ps203's test setup is not self-contained, and the unapply drops its staff action (finding 2).
- **Auto-merged `apps/admin/src/contract/admin.ts`, `apps/admin/src/lib/roles.ts`, `apps/admin/test/db/rights.test.ts`.** Each holds both sides exactly. Diffed against main, each shows only ps203's lines: `PLACE_KINDS`, `PLACE_KIND_DECISIONS`, `placeKind.set`, the `categories` screen and the `placeKind.set` dummy input. Each of those is identical to `git diff 9c124f40 cea534f2`. Diffed against ps203, each shows only main's lines: `handCheck.draw`, `handCheck.record` and their dummy inputs. Each of those is identical to `git diff 9c124f40 0d9fafc6`.

## Tests run

- `git grep -n -E "^(<<<<<<<|>>>>>>>)"`: printed nothing.
- `pnpm install --frozen-lockfile`: 1192 packages added, then ERR_PNPM_IGNORED_BUILDS for esbuild and sharp (as the builder saw). The tests below were not affected.
- `pnpm --filter @tonightly/admin test`: `Test Files  5 passed (5)`, `Tests  62 passed (62)`.
- `pnpm --filter @tonightly/admin typecheck`: `tsc --noEmit` printed nothing (pass).
- In `services/ingest`, after `pip install -r requirements-dev.txt`: `python3 -m pytest -q tests/test_categories.py tests/test_categorise.py tests/test_categorise_db.py` gave `117 passed, 2 skipped`. The two skipped tests are the `test_categorise_db.py` database cases, because no `DATABASE_URL` is set.
- Not run: `supabase/tests/ps203_place_kinds_test.sql`, `services/ingest/tests/test_categorise_db.py` against a database, and `apps/admin/test/db/*`. There is no database here: `docker ps` cannot reach a daemon. They are still owed at the server gate.
- Not done: a browser check of the Categories and Quality pages.
