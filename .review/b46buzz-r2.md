Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] packages/ranking/sql-tests/b46_002_buzz_hourly_test.sql:71 New case 4b fails whenever the suite runs between 22:00 and 23:59 UTC (01:00 to 02:59 in Nairobi). It records the "few left" signal again at h0 + 20 minutes, where h0 is the last full hour. In those two hours the first sighting (h0 - 2 hours) and the new one fall on different Nairobi days. So `record_buzz` writes a second row instead of updating the first, and the check at line 76 stops with "more than one row returned by a subquery". Reproduced by pinning h0 to 21:00 and to 22:00 UTC: both stop at line 76. At 10:00 and 20:00 UTC all 27 checks pass. Suggested fix: pin h0 to a fixed past hour that is mid-day in Nairobi (as the other buzz tests do with fixed times), or record the re-sighting with an explicit `day` equal to the first row's day.
2. [minor] supabase/migrations/20261203130100_b46_03_buzz_first_seen.sql:7 and docs/product/19-social-buzz.md:143 Both say a retry of the same hour gives the same rows or labels, "whatever was seen again in between". That holds for the timing of a re-seen signal (the round-1 major, now fixed), but not in two normal cases. (a) A row re-seen after the hour with larger counts: `record_buzz` keeps the larger `mentions`, `voices` and `engagement`, and the retry uses them. Tested: a press mention re-recorded with mentions 1 to 3 and voices 1 to 2 moves the place's score from 1 to 3 on the retry. (b) A signal written after the run but dated inside the hour (an adapter that sends the post's own time): `first_observed_at` is the data time, not the write time, so the retry counts it. Tested: score 3 to 4 and mentions 2 to 3 on the retry. Labels do not blink off, and the retry uses newer true data, so the result is not wrong. But the stated promise is stronger than the code. Suggested fix: change the two sentences to "a retry never drops a signal it counted before; it may count newer data", or clamp the counts too (keep a copy of the counts at first sighting), whichever Nilay prefers. The hand-over's known limits list only the "last seen" times.
3. [minor] supabase/migrations/20261203130100_b46_03_buzz_first_seen.sql:76 The filter `least(o.observed_at, as_of) >= since` cannot use the `buzz_observations_time_idx` index on `observed_at` that the old `o.observed_at >= since` used. Nothing ever deletes old rows from `ranking.buzz_observations`: only a source purge does. So the hourly run now reads the whole table every hour, and that read grows over time. Because `since` is always before `as_of`, the filter means the same as `o.observed_at >= since`. Suggested fix: write `o.observed_at >= since and o.first_observed_at <= as_of` (same result, uses the index). Optionally add an index on `first_observed_at`.
Tests: pass
Verdict: minors only

## Earlier blockers and majors (round 1)

- Round 1, major 1 (hourly run pinned to the hour versus `observed_at`): **fixed**. New migration b46_03 adds `first_observed_at`. A trigger sets it on insert, and a second trigger keeps it on update. `refresh_buzz` counts a row when it was first seen by `as_of` and reads its time as `least(observed_at, as_of)`. Diffing the old and new `refresh_buzz` bodies shows only those two lines changed. I re-ran round 1's attack on fixed times: "few left" first seen at 09:40 Nairobi; the 10:00 run gives 1 label; the page is checked again at 10:01 (same row updated); a retry of hour 10:00 at 10:50 still gives 1 label, Selling fast, a buzz sheet that is not empty, and the same labels, scores and counts. A signal first seen after the hour is left out of that hour and counted in the next. An older hour is still skipped once a newer hour has run. `first_observed_at` cannot be moved by an update or forged on insert.
- Round 1, major 2 (`grant select on ranking.buzz_runs to service_role`): **fixed**. The grant line is gone from b46_02, and b46_03 revokes it for databases that already ran b46_02. Ops read the log through `ranking.buzz_run_log()`: security definer, empty search path, service key only, row limit clamped to 1 to 2200. `b25_001` lists it and passes 14 of 14. I checked select, insert, update and delete on `buzz_runs` for service_role, authenticated, anon, tonightly_warehouse and tonightly_discovery: none is held. A direct read as the service key is refused (42501), and so is the log reader as an app user. The two trigger functions cannot be called by any API role.
- On the schema before the fix (no b46_03, grant restored), the new tests catch both majors: b25_001 fails checks 3 and 5, and b46_002 stops at the `first_observed_at` check.
- Round 1 minors 3 to 10 are not touched by this fix (as its brief said) and are still open as written in `.review/b46buzz-r1.md`. They are not repeated above.

## Was round 1 earned (decision 144 (6))

- Brief "Done when" with a test per edge case: the builder's brief lives with the orchestrator, not in this repo, so I could not read it. The fix hand-over has a table with one test per major.
- Full tests and lint pasted: the fix hand-over pastes the full ranking pgTAP folder (all six files), the ranking unit tests and the warehouse unit tests. It says ranking `test:db` and the warehouse database tests were not run, because it had no Docker stack. I ran both (below) and they pass, so the gap hid nothing this time.
- Self-check with known limits: present.

## What I checked and how

Branch `origin/oracle/b46buzz` at 99f1741. Fix diff `git diff 0f5b23e origin/oracle/b46buzz`: 7 files. The code changes are the new migration b46_03, one line removed from b46_02, test cases 4b and 4c in b46_002, and one name added to b25_001. `main` has moved 3 commits since 66a47eb25, and none of them adds a migration.

Set-up: this cloud container, local Postgres 16 with pgvector 0.8.7, pgTAP and PostGIS. Supabase roles and the auth, vault, storage and realtime schemas are stubbed. Every migration was applied unchanged. All data was made up and rolled back. No CI was run (rule 11).

- ranking pgTAP `sql-tests/` (all six files): 130 checks, 0 failed (b25_001 14, b25_002 9, b25_003 36, b25_004 2, b46_001 42, b46_002 27).
- ranking `test:db` (`RANKING_DB=1 vitest run --config vitest.db.config.ts`, fixture world loaded): 5 files, 39 of 39 passed.
- ranking `vitest run`: 8 files, 85 of 85 passed. `tsc --noEmit` and `eslint .`: exit 0. I first built `@tonightly/geo` and `@tonightly/fixtures`, which this clone had not built.
- ui-web: typecheck and lint exit 0; 5 files, 294 tests passed. ui-native: typecheck and lint exit 0; 6 files, 348 tests passed.
- services/warehouse: `pytest -m "not integration"` 49 passed. `tests/test_buzz.py tests/test_buzz_hourly.py` against the database (tonightly_b32, cloned from the migrated schema): 11 passed, none skipped. `ruff check`: clean.
- `supabase/tests` (B08 and later): 2317 checks, 1 failed, identical on the fixed and pre-fix schemas. The one failure is `015_b09_api_test` check 14 ("the service key makes an account anchor"), which comes from my auth stub, not this branch.

Attacks on the fix (22; none found a blocker or major):
1. Round-1 repro: re-seen after the hour, then the hour retried. Held.
2. Counts grew after the hour, then the hour retried. The retry changes (finding 2).
3. A late-written signal dated inside the hour. The retry changes (finding 2).
4. A signal first seen after the hour is left out of hour h. Held.
5. ...and counted in hour h+1. Held.
6. An older hour is skipped once h+1 has run. Held.
7. Update `first_observed_at` directly. Held (the trigger keeps it).
8. Insert with a forged `first_observed_at`. Held (overwritten).
9. `observed_at` earlier than first seen on any row. None.
10. Table rights on `buzz_runs` (5 roles, 4 rights). None held.
11. Direct read of `buzz_runs` as the service key. Refused.
12. `buzz_run_log` as authenticated, anon, warehouse or discovery. Refused.
13. `buzz_run_log` is security definer with an empty search path. Yes.
14. `buzz_run_log` with a null, negative or 1-row limit. Bounded.
15. Calling the trigger functions as an API role. Refused.
16. The warehouse still reads `wh_export.buzz_observations`. Yes.
17. Deletes and purges with the new triggers. Work.
18. The new tests run on the pre-fix schema. They fail, so they catch both majors.
19. Test 4b at different hours of the day. Fails 22:00 to 23:59 UTC (finding 1).
20. Migration order: b46_03 (130100) sorts after b28 (130000). Fine. b46_02 is still out of order (round-1 minor 4).
21. Index use of the new filter. Lost (finding 3).
22. `supabase/tests` regression between the fixed and pre-fix schemas. Identical.

Rule checks: no secrets, personal data or hard-coded paths in the fix diff. Commits are authored as Jenga Labs and jenga-cloud. Nothing on `main` changed. No new mention of the AI vendor in code or docs. The one hit is a branch name in round 1's hand-over, assigned by the orchestrator.
