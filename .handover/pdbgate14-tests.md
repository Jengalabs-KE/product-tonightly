Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: ran one database test gate on each of the ten branches and compared every failure with main (9c124f40).
8 branches show a failure and 2 pass (ps19 with 17 tests skipped, ps17). No failure was shown to be caused by a branch.
ps212, ps11 and ps15 have newer commits that are not tested, and so does ps14, which is now on main. No code changed.

## Read this first: origin moved while the gates ran

Other sessions pushed from this shared repository during the run. origin/main left 9c124f40 (ps16 and ps18 landed at 00:43
on 9 Dec, more at 04:33) and all ten branch tips changed.

- From the ps16 re-run on, the turbo filter is `...[9c124f40]`, not `...[origin/main]`: with a branch already landed,
  `origin/main` no longer selects its packages (the first ps16 run skipped @tonightly/api). Base runs are on 9c124f40.
- ps115 and ps16 are run again below; their first rows are replaced.
- **Four results are for an older commit. The newer commits are not tested:**
  - ps212: tested 71710005, now 221ec36b (job and ingest scripts, one new migration).
  - ps14: tested 6fb8364e, now 6178424d (a new API admin route, admin scripts, staging files). 6178424d is on main.
  - ps11: tested 435e6264, now 6134d665 (plans code, mobile plan screens, its migration and pgTAP test edited).
  - ps15: tested 28631ef0, now f54ce590 (plans lock and close code, mobile, web, shared packages).
- At the end of the run, the latest tips of ps14, ps16 and ps18 were on origin/main. The other seven were not.

## Results

In every branch `pnpm install --frozen-lockfile` exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not
approved). All packages are installed and the later commands run, so it is not counted as a branch failure.

| branch | SHA | command | pass/fail | counts |
| --- | --- | --- | --- | --- |
| oracle/ps212 | 71710005 | test-db.sh (fresh database) | pass | 66 migrations |
| oracle/ps212 | 71710005 | turbo lint, typecheck (scope: @tonightly/api) | pass | - |
| oracle/ps212 | 71710005 | turbo test @tonightly/api | **FAIL** | files 3 failed, 58 passed; tests 14 failed, 691 passed, 11 expected fail, 2 skipped (718); 2 suites failed in set-up |
| oracle/ps212 | 71710005 | pgTAP | pass | 31 files, 3946 ok, 0 not ok, 0 errors |
| oracle/ps212 | 71710005 | infra/jobs/test.sh | pass | 59 passed, 0 failed |
| oracle/ps212 | 71710005 | infra/monitoring/test.sh | pass | 50 passed, 0 failed; part 2 skipped (no Postgres binaries on the server), part 3 ran instead |
| oracle/ps212 | 71710005 | takedown-drill.sh (pdbgate14_drill) | pass | 38 passed |
| oracle/ps14 | 6fb8364e | test-db.sh (fresh database) | pass | - |
| oracle/ps14 | 6fb8364e | turbo lint, typecheck (admin, api, mobile, web) | pass | - |
| oracle/ps14 | 6fb8364e | turbo test @tonightly/api | **FAIL** | files 4 failed, 58 passed; tests 15 failed, 703 passed, 11 expected fail, 2 skipped (731) |
| oracle/ps14 | 6fb8364e | turbo test @tonightly/mobile | **FAIL** | files 1 failed, 60 passed; tests 1 failed, 1204 passed, 3 skipped (1208; none is a database test) |
| oracle/ps14 | 6fb8364e | turbo test @tonightly/web, @tonightly/admin (unit) | pass | web 712 passed; admin 38 passed |
| oracle/ps14 | 6fb8364e | pgTAP | pass | 31 files, 3946 ok, 0 not ok, 0 errors |
| oracle/ps14 | 6fb8364e | admin collections database tests | pass | 2 files, 53 passed |
| oracle/ps14 | 6fb8364e | test_seed_demo_collections.py | pass | 15 tests OK, none skipped |
| oracle/ps14 | 6fb8364e | infra/staging/test-staging.sh | pass | 18 checks ok |
| oracle/ps11 | 435e6264 | test-db.sh (fresh database) | pass | - |
| oracle/ps11 | 435e6264 | turbo lint, typecheck (api, contracts, mobile, notify, web) | pass | - |
| oracle/ps11 | 435e6264 | turbo test @tonightly/api | **FAIL** | files 3 failed, 58 passed; tests 14 failed, 708 passed, 11 expected fail, 2 skipped (735) |
| oracle/ps11 | 435e6264 | turbo test @tonightly/mobile | **FAIL** | files 2 failed, 59 passed; tests 2 failed, 1202 passed, 3 skipped (1207) |
| oracle/ps11 | 435e6264 | turbo test contracts, notify, web | pass | contracts 27; notify 221; web 731 passed |
| oracle/ps11 | 435e6264 | pgTAP | pass | 32 files, 3979 ok, 0 not ok, 0 errors |
| oracle/ps11 | 435e6264 | infra/staging/test-staging.sh | pass | 19 checks ok |
| oracle/ps15 | 28631ef0 | test-db.sh (fresh database) | pass | - |
| oracle/ps15 | 28631ef0 | turbo lint (api, contracts, huddle-engine, mobile, notify, tests, web) | pass | - |
| oracle/ps15 | 28631ef0 | turbo typecheck (same) | **FAIL** | @tonightly/tests only: 1 error; the other packages pass |
| oracle/ps15 | 28631ef0 | turbo test @tonightly/api | **FAIL** | files 3 failed, 59 passed; tests 14 failed, 712 passed, 11 expected fail, 2 skipped (739) |
| oracle/ps15 | 28631ef0 | turbo test @tonightly/mobile | **FAIL** | files 2 failed, 59 passed; tests 2 failed, 1208 passed, 3 skipped (1213) |
| oracle/ps15 | 28631ef0 | turbo test contracts, huddle-engine, notify, tests, web | pass | 26; 180; 221; 362 passed + 4 expected fail + 48 todo; 702 |
| oracle/ps115 | e1fef274 (moved) | test-db.sh (fresh database) | pass | - |
| oracle/ps115 | e1fef274 | turbo lint, typecheck (api, contracts, mobile, notify, web) | pass | - |
| oracle/ps115 | e1fef274 | turbo test @tonightly/api | **FAIL** | files 4 failed, 56 passed; tests 15 failed, 688 passed, 11 expected fail, 2 skipped (716) |
| oracle/ps115 | e1fef274 | turbo test @tonightly/mobile | **FAIL** | files 2 failed, 61 passed; tests 2 failed, 1227 passed, 3 skipped (1232) |
| oracle/ps115 | e1fef274 | turbo test @tonightly/notify | **FAIL** | files 1 failed, 10 passed; tests 1 failed, 220 passed (221) |
| oracle/ps115 | e1fef274 | turbo test contracts, web | pass | 50; 724 passed |
| oracle/ps16 | a4963fb5 (moved: only hand-over and review files removed) | test-db.sh (fresh database) | pass | - |
| oracle/ps16 | a4963fb5 | turbo lint, typecheck (api, web) | pass | - |
| oracle/ps16 | a4963fb5 | turbo test @tonightly/api | **FAIL** | files 3 failed, 58 passed; tests 14 failed, 703 passed, 11 expected fail, 2 skipped (730) |
| oracle/ps16 | a4963fb5 | turbo test @tonightly/web | pass | 737 passed |
| oracle/ps114 | 4b0f1ade (moved) | test-db.sh (fresh database) | pass | - |
| oracle/ps114 | 4b0f1ade | turbo lint, typecheck (agents, api) | pass | - |
| oracle/ps114 | 4b0f1ade | turbo test @tonightly/api | **FAIL** | files 3 failed, 57 passed; tests 14 failed, 689 passed, 11 expected fail, 2 skipped (716) |
| oracle/ps114 | 4b0f1ade | turbo test @tonightly/agents | pass | 35 files, 1964 passed |
| oracle/ps114 | 4b0f1ade | apps/api/src/modules/ask/test (3 files the branch changes) | **not run** | turbo does not include them; the brief names no extra command |
| oracle/ps19 | f66e1e16 (moved) | test-db.sh (fresh database) | pass | - |
| oracle/ps19 | f66e1e16 | turbo lint (ingest; it has no typecheck) | pass | ruff: all checks passed |
| oracle/ps19 | f66e1e16 | turbo test @tonightly/ingest (pytest, turbo selected it) | pass, **17 skipped** | 222 passed, 17 skipped |
| oracle/ps17 | 046fde66 (moved) | test-db.sh (fresh database) | pass | - |
| oracle/ps17 | 046fde66 | turbo lint, typecheck, test | nothing to run | the branch changes no package (0 tasks) |
| oracle/ps17 | 046fde66 | infra/staging/test-staging.sh (static, no --build) | pass | 80 checks ok, 0 failed |
| oracle/ps18 | 30d96fa0 (moved: only a hand-over file removed) | test-db.sh (fresh database) | pass | - |
| oracle/ps18 | 30d96fa0 | turbo lint, typecheck (mobile, web) | pass | - |
| oracle/ps18 | 30d96fa0 | turbo test @tonightly/mobile | **FAIL** | files 1 failed, 61 passed; tests 1 failed, 1211 passed, 3 skipped (1215) |
| oracle/ps18 | 30d96fa0 | turbo test @tonightly/web | pass | 708 passed |

## Failures

### oracle/ps212 (run 8 Dec 23:50 to 9 Dec 00:00 Nairobi time)

**All 14 failures, the 2 failed suite set-ups and the 2 skips also happen on main (9c124f40), with the same errors**
(base run of these three files 9 Dec 01:15: 14 failed, 32 passed, 2 expected fail, 2 skipped of 50). Not caused by ps212.

- `test/contract/buzz.test.ts` > a labelled place and a labelled event return buzz and a sheet > place: the detail reply
  carries buzz, and the buzz route carries buzz and the sheet. `AssertionError: expected [ { family: 'press', …(3) } ]
  to deeply equal [ … ]` ("when" is "" instead of "5 hours ago").
- `test/contract/plans-cancel.test.ts` > cancel (T12) > a checked-in plan and the end states refuse; only the organiser
  can cancel or re-open. `POST …/check-in: expected 200, got 409 "Check-in opens an hour before the table time."`
- `test/contract/plans-cancel.test.ts` > re-open the vote (T10) > refuses on shape D, which has one place and no vote.
  `expected [ 'plan_expire', 'plan_rsvp_by', …(1) ] to deeply equal [ 'plan_rsvp_by' ]`
- `test/scenarios/shapes-bc.test.ts`, 11 tests, all `AssertionError: K13 is 2 hours before the table: expected <n> to be
  less than 1000`:
  - shape C: row 1 > row 1: 3 of 5 In on one place and a slot; the organiser's Yes is an early lock; all told; booked
  - shape B: rows 5 and 6 > row 5: nobody answers; K1 asks the organiser only; K2 locks as default_pick; all told; booked
  - shape B: rows 5 and 6 > row 5: a friend who only answered a time slot has replied, so K2's reason is deadline
  - shape B: rows 5 and 6 > row 6: only the organiser answers; K2 locks as default_pick, all told, booked
  - shape B: rows 5 and 6 > row 6: the organiser's Just pick locks now, before K1, and books
  - shape C: rows 5 and 6 > row 5: nobody answers; K1 asks the organiser only; K2 locks as default_pick; all told; booked
  - shape C: rows 5 and 6 > row 5: a friend who only answered a time slot has replied, so K2's reason is deadline
  - shape C: rows 5 and 6 > row 6: only the organiser answers; K2 locks as default_pick, all told, booked
  - shape C: rows 5 and 6 > row 6: the organiser's Just pick locks now, before K1, and books
  - shape C: row 4, a tie on the place and on the slot > 2 In each: fewer Pass wins the place (step 3); K2 locks as
    deadline; all told; booked
  - shape B: row 4, a tie on the slot > a tie of 2 each locks at K2 as deadline (the answers are replies); booked
- Skipped (not passed): `shape B finding: the winning slot is never applied` and `shape C finding: …` >
  a slot tie goes to the earlier slot: the table time is that slot. Their suite set-up failed with the same K13 error.

### oracle/ps14 (run 9 Dec 01:21 to 01:55)

- The same 14 tests as ps212 in `test/contract/buzz.test.ts`, `test/contract/plans-cancel.test.ts` and
  `test/scenarios/shapes-bc.test.ts`, same errors, plus the same 2 skips: **also on main**.
- `apps/api test/cost-map.test.ts` > lists every paid call in this package in the cost map. It runs the agents cost-map
  tests inside itself; 4 of those 54 hit `TestTimeoutError: Test timed out in 5000ms` (does not read an address-checker-only
  import from node:net as an outbound call; still reads real node:net use as an outbound call; reads the outbound calls the
  old pattern missed; finds the WhatsApp sends written a little differently). **Also on main** (same test fails there; one
  inner 5000ms time-out).
- `apps/mobile src/features/plan/__tests__/sheet.test.tsx` > with no plan there is nothing to record into > Message them on
  WhatsApp opens the written message; They said yes is not saved and the sheet says so. `TestingLibraryElementError: Unable
  to find an accessible element with the role "button" and name "Message them on WhatsApp"`. **Also on main** (same error).

### oracle/ps11 (run 9 Dec 01:57 to 02:31)

- The same 14 API tests (buzz, plans-cancel, shapes-bc) and 2 skips: **also on main**.
- `apps/mobile src/features/plan/__tests__/sheet.test.tsx` > … Message them on WhatsApp … (as ps14): **also on main**.
- `apps/mobile src/features/me/__tests__/reskin.test.tsx` > each screen renders in light and dark > Take after a plan: a
  snapshot in each theme, and the two differ. `Snapshot … > dark 1 mismatched`. **Not caused by the branch (intermittent):**
  the file passed on main, and passed on a second run of 435e6264 (31 of 31).

### oracle/ps15 (run 9 Dec 02:38 to 03:16)

- The same 14 API tests (buzz, plans-cancel, shapes-bc) and 2 skips: **also on main**.
- `apps/mobile src/features/plan/__tests__/sheet.test.tsx` > … Message them on WhatsApp … (as ps14): **also on main**.
- `apps/mobile src/features/night/__tests__/screens.test.tsx` > Square up on the routes > a failed I've paid shows the error
  in the sheet and Try again sends it. `expected 'You pay Wanjiru' to be 'Waiting for Wanjiru'`. **Not caused by the branch
  (intermittent):** the file passed on main, and passed on a second run of 28631ef0 (41 of 41).
- `@tonightly/tests` typecheck: `apps/mobile/src/shell/optimistic.ts:4:59 - error TS6142: Module './frame' was resolved to
  …/shell/frame.tsx, but '--jsx' is not set.` **Also on main** (same error).

### oracle/ps115 at e1fef274 (run 9 Dec 05:14 to 05:51)

The first run used the old tip e06acec0, although the branch had moved to e1fef274 by then. This is the re-run.

- The same 14 API tests (buzz, plans-cancel, shapes-bc) and 2 skips: **also on main**.
- `apps/api test/cost-map.test.ts` > lists every paid call in this package in the cost map. Inner failure: still reads real
  node:net use as an outbound call, `TestTimeoutError: Test timed out in 5000ms`. **Also on main** (same outer test fails).
- `services/notify test/cost-map.test.ts` > lists every paid call in this package in the cost map. Inner failure: reads the
  outbound calls the old pattern missed, `TestTimeoutError: Test timed out in 5000ms`. **Not caused by the branch
  (intermittent):** passed on main, and passed on a second run of e1fef274.
- `apps/mobile src/features/plan/__tests__/sheet.test.tsx` > … Message them on WhatsApp … (as ps14): **also on main**.
- `apps/mobile src/shell/__tests__/shell-walk.test.tsx` > the shell in light > opens on Today and walks every tab: each old
  screen draws under the new bar, and none crashes. `expected Set{} to deeply equal Set{ 'light' }`. **Also on main**, with
  less certainty than the others: on main the same check failed in the **dark** theme in one of two runs
  (`expected Set{} to deeply equal Set{ 'dark' }`). On ps115 the light one failed both times. The branch's mobile changes
  are phone-number reading and the Members screen.

### oracle/ps16 (re-run 9 Dec 05:53 to 06:11)

- The same 14 API tests (buzz, plans-cancel, shapes-bc) and 2 skips: **also on main**. Nothing else fails.

### oracle/ps114 (run 9 Dec 06:14 to 06:27)

- The same 14 API tests (buzz, plans-cancel, shapes-bc) and 2 skips: **also on main**. Nothing else fails.
- Not covered: `apps/api/src/modules/ask/test/ask.test.ts`, `level1-route.test.ts`, `level1.test.ts`. The branch changes
  them, but `pnpm test` in apps/api only runs `test/**`. They need `-c src/modules/ask/vitest.config.ts`.

### oracle/ps19 (run 9 Dec 06:29 to 06:30)

- No failures. No database test was skipped.
- Skipped (not passed), because the ingest test container mounts only `services/ingest`:
  - `tests/test_city.py` (2): test_migration_refuses_overlap_and_orders_the_place_choice, test_migration_shape
    ("the migrations are outside services/ingest").
  - `tests/test_staging_runbook.py` (all 15, "docs/ops/STAGING.md not mounted"): test_every_shell_block_parses,
    test_undo_restores_the_named_file_not_deploy_rollback, test_guard_is_real_and_no_password_is_typed,
    test_backup_gates_the_load, test_overture_dry_run_names_the_release, test_stub_backup_then_load,
    test_stub_failed_dump_stops_the_load, test_stub_old_backup_is_kept_and_load_is_refused,
    test_stub_guard_blocks_when_not_staging (3 cases), test_stub_guard_accepts_a_query_suffix,
    test_stub_undo_restarts_even_when_restore_fails, test_stub_undo_without_a_file_changes_nothing, test_bash_is_available.
    The branch added this file, and the normal test command never runs it.

### oracle/ps17 (run 9 Dec 06:32)

- No failures. Note: at this tip `test-staging.sh` also calls `deploy.sh ... --apply`, with a fake `docker` first on the PATH.
  I read deploy.sh first: its only outside command is `docker`. Nothing real ran; the staging containers were not restarted.

### oracle/ps18 (run 9 Dec 06:33 to 06:46)

- `apps/mobile src/features/plan/__tests__/sheet.test.tsx` > … Message them on WhatsApp … (as ps14): **also on main**.

## Summary

"FAIL" means at least one command failed. "None from the branch" means each failure also happens on main or is intermittent.

| branch | result | from the branch? |
| --- | --- | --- |
| ps212 | FAIL (API) | none from the branch; pgTAP, jobs, monitoring and drill pass |
| ps14 | FAIL (API, mobile) | none from the branch; the other checks pass |
| ps11 | FAIL (API, mobile) | none from the branch; pgTAP and staging checks pass |
| ps15 | FAIL (typecheck, API, mobile) | none from the branch |
| ps115 | FAIL (API, mobile, notify) | none shown; see the note on shell-walk |
| ps16 | FAIL (API) | none from the branch |
| ps114 | FAIL (API) | none from the branch; the 3 changed `modules/ask` test files were not run |
| ps19 | pass, 17 skipped | - |
| ps17 | pass | - |
| ps18 | FAIL (mobile) | none from the branch |

Files changed: .handover/pdbgate14-tests.md
Wiring files touched: none

Self-check against the brief:
- All ten branches have rows with SHA, commands, pass or fail and counts: yes.
- Every failing test is named and marked: yes. Three are marked "intermittent", a case the brief's three labels do not cover.
- Only the hand-over committed; worktrees, `tmp-gate/` and databases gone: yes. `pdbgate14_api`, `tonightly_b27_pdbgate14`
  and `pdbgate14_drill` are no longer in the database list, and no worktree is left under this folder.
- Hand-over says finished and is committed: yes.

Known limits:
- The newer commits of ps212, ps14, ps11 and ps15 are not tested (see "Read this first").
- "Main" means 9c124f40. Current origin/main was not tested, so some of these failures may be fixed there.
- Failing files were run on main without the rest of their package.
- `pnpm test` leaves out the API module tests (`apps/api/src/modules/*/test`), the admin database tests (except the ps14
  collections run) and the mobile integration tests.
- 17 ingest tests are skipped on ps19, including the whole runbook test file the branch adds.
- Mobile skips 3 tests in the branches that run it; they need screenshot tools, not a database.
- Monitoring test part 2 was skipped (ps212).
- The server was busy. The 5 second time-outs are probably from that.

What is left or risky:
- Main (9c124f40) has failing checks of its own: 14 API tests, the API cost-map test, the mobile WhatsApp sheet test and the
  tests-package typecheck. Until they are fixed, a red gate does not tell a good branch from a bad one.
- Several look tied to the date or time (K13 times, check-in too early, "5 hours ago"). I did not check the cause.
- Gate ps212, ps11 and ps15 again on their final commits before they land.

## Founder said
nothing
