# Review: pdbgate2, round 1

Reviewed: `oracle/pdbgate2` at 53b60444 against `main` (merge base 24bdd68d). Only `.handover/pdbgate2-results.md`
and `.handover/pdbgate2-tests.md` differ. Runs are from 4 Dec and were judged against the SHAs they name.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] .handover/pdbgate2-results.md:8-23 The merge advice for pltrend says more than the rows show. (a) pltrend was tested alone. Its pgTAP ran on the plain branch database (24 files), never on `pdbgate2_pltrend_merged`, so main's `g3_pilot_events` and `pex_dayparts` pgTAP files never ran with pltrend's migrations. Note 7 (lines 82-84) lists plb43, plself2, pguest and pladmin as tested alone, but not pltrend. (b) pltrend and pladmin conflict with each other: both change `apps/admin/test/db/rights.test.ts`, and `git merge-tree --write-tree a1a0b673 65bdb0f5` reports a content conflict there (each merges cleanly onto main 5f50a40d on its own). Fix: say in the summary that pltrend was tested alone, and that whichever of pltrend and pladmin lands second needs the rights.test conflict resolved, then apps/admin `--project db` and the whole pgTAP suite run on the merged tree.
2. [minor] .handover/pdbgate2-results.md:15,60 "pladmin: passed" says more than the run shows. pladmin's only database-test change is a new check in `apps/admin/test/db/rights.test.ts` that runs only when the collections SQL (`apps/admin/src/collections/sql/b21_02_collections.sql`) is loaded. The `--project db` harness (`test/db/harness.ts:21`) loads only the `_b21_` migrations, so that check never ran: 99 / 0 / 0 in 4 files is the same count as plain main. pladmin's other change (`e2e/collections-publish.spec.ts`) and the collections database tests were left out (line 162). Fix: say that this run did not test pladmin's own change, and name the command that would (the `test/collections/vitest.config.ts` database tests, or the e2e spec).
3. [minor] .handover/pdbgate2-results.md:31,36,41,43,55,63-65 The table does not show which database the apps/api vitest runs used. At every tested SHA the tests connect through `TEST_DATABASE_URL` (`apps/api/test/helpers.ts:13`), which defaults to the shared `tonightly_api_test`. `TEST_DB_NAME` only names the database that `test-db.sh` builds, and `TEST_DB_REUSE=1` skips the build. No row records `TEST_DATABASE_URL`, but the admin, ranking and guest rows do record their database variables. If it was not set, these rows (and plself2's "which migrations the database got") describe a shared database, not the `pdbgate2_*` one, and the run wrote to a database that was not its own. Fix: record the `TEST_DATABASE_URL` used for each API row. If it was not set, run those rows again.
4. [minor] .handover/pdbgate2-results.md:155-158 The "other duplicate numbers" list misses `20261205150000`. On 4 Dec `oracle/plsblock` (126db3e2, 03:13) held `20261205150000_plsblock_02_plan_messages.sql`, which has the same number as main's `20261205150000_g2_04_review_fixes.sql`. Line 136 says only that plsblock_01 needs a new number. Fix: add the row and say that both plsblock files need new numbers. (plsblock has since moved both files to `20261211150000`/`150100`.)

## What holds

- Round 1 was earned. The brief has a "Done when" with a check for each line. The builder recorded counts and first failure lines for each command, plus the migration log lines. The known limits are listed under "Not run, or run differently", "Left out" and Notes 1-7. There is no line-by-line check against "Done when", but the limits are stated.
- Done when: targets 1 to 5, item 0 and item 6 all have rows with counts. Ingest shows 0 skipped. The three pltrend migrations are shown applying after main's 52. The migration report has `git ls-tree` lines. Only the two hand-over files differ. The drop of all 11 databases is stated (it cannot be checked from here).
- Failure causes are right. 015: `pltrend_02` adds the `trending_hourly` row to `job_schedules`, so 5 jobs become 6; main's 015 expects 5. pltrend-fix2 (331e94c3) later set it to 6. "Let Tilly pick": main 86ccbc8f's test (plg3d) expects only `plan_rsvp_by`, and plg3t's new `plans/timers.ts` adds `walkin_offer` and `plan_expire`. plg3t at 33c15097 does not contain that test, so the merge causes the failure. plg3t-fix1 (aafff2f7) later changed the test.
- Every named suite exists at its SHA, and the counts match where they can be counted: ingest collects 77; plself2 57 (with `it.each`); guests 24; api trending 4+8; ranking db 5; ranking unit 27 and admin unit 16, both rerun here. No test file is named `loop` (note 3 is right).
- Method changes. Ingest in the container: `PYTHONPATH` points at the mounted worktree, so the branch's code ran. With a database set, 0 skipped is plausible; without one, 20 of the 77 skip. Other database names: the ranking and notify scripts refuse other names, and `db-create.sh` builds from the worktree's migrations. `--remote=`: I could not check the CLI flag here, but the results point at the intended databases: 6 jobs on pltrend, 5 on main, 24 against 26 files.
- Migration report, recomputed: no added migrations on plb43, plself2, pguest, pladmin or plg3t. pltrend adds exactly the three files named. `pltrend_01` sorts before main's latest (`20261206121200`). The `20261205140000` table matches every ref as it stood on 4 Dec (b44v at 110fa2fe, plsblock at 126db3e2). `merge-pltrend-mac` holds `pltrend_01` as `20261204130000`. Apart from finding 4, the "other duplicates" list is right.
- Rules: no product code, tests or `main` changed. The only credentials are the local test defaults (`postgres:postgres@127.0.0.1:54422`). No personal data, no home paths. The host name `jenga-cloud` already appears in `CLAUDE.md`.

## Checks run here

- `git diff --name-only origin/main...origin/oracle/pdbgate2`: only the two files. Held.
- `git diff --diff-filter=AR` for the five SHAs and plg3t against main 5f50a40d, and `git ls-tree` over all 540 `origin/oracle/*` refs, as they are now and as they stood at the run (newest first-parent commit before 4 Dec 03:21). Held, apart from finding 4.
- `git merge-tree` of pltrend and pladmin onto main 5f50a40d (both clean) and onto each other (conflict, finding 1).
- `git grep` for conflict markers at a1a0b673: none.
- packages/ranking at 65bdb0f5: `vitest run test/trending.test.ts`, 27 passed (the table says 27).
- apps/admin at 65bdb0f5: `vitest run --project unit test/unit/trending.test.tsx`, 16 passed (the table says 16).
- services/ingest at 9964860d, with no database: 57 passed and 20 skipped, 77 in all (the table says 77).
- Not run: any database test. There is no database container in this cloud session, and the brief says not to repeat the database runs.

Tests: pass
Verdict: minors only
