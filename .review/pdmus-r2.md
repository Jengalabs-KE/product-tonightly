# Review: pdmus (music charts), round 2

Reviewed: the fix diff only, `git diff fa9e7421 f5d4ccfd` (merge of part fix1; 4 files, 68 added lines), on `oracle/pdmus` at f5d4ccfd. Also read: `.review/pdmus-r1.md`, `.handover/pdmus-build.md`, `.handover/pdmus-fix1.md`, the whole migration `20261209112000_pdmus_music_charts.sql`, the writer role section of `20261203121000_b26_01_discovery_live.sql`, `ChartStore` in `charts.py`, `connect_postgres` in `db.py`, and `001_coverage_test.sql`. Reviewer: a fresh session that did not write this code.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] supabase/tests/pdmus_music_charts_test.sql:53-77 Section 1b checks insert, read and a plain update as `tonightly_discovery`, but not the two other things the job does as that role: `ChartStore.save_feed_state` (an `insert ... on conflict do update`) and `ChartStore.purge` (deletes). The `for all` policy covers both, and this review ran both on Postgres as the writer (below), so nothing is broken. Also, the paused-source `throws_ok` (line 73) passes with or without the new policy, because the guard is a BEFORE trigger and fires before the row-level check; it shows the guard holds for the writer, not that the policy exists (checks 11 to 15 do that). Fix (optional): as the writer, run the feed-state upsert and one `delete from public.discovery_music_chart_entries where source_id = 'music:t2:ke'`, and check the row counts.
Tests: pass (`timeout 900 uv run pytest tests/test_charts.py tests/test_cli.py tests/test_adapters.py` in services/discovery: "55 passed, 120 warnings in 0.74s", Python 3.13. The database test was also run, on a local stand-in database, not the full Supabase stack: 29 of 29 pass with the fix, and it fails without it; see below. `001_coverage_test.sql` was not run; it is checked by reading and by comparing the rights.)
Verdict: minors only

## Round 1 blocker: fixed

Check used: the round 1 attack, re-run on a real Postgres 16 with pgTAP 1.3.2. No full Supabase database was available here (no Docker daemon), so I built a local stand-in. It has the `anon`, `authenticated`, `service_role` and `tonightly_discovery` roles (nologin noinherit, granted to `postgres` and `service_role`, as in b26_01). It has `public.sources`, `public.discovery_sources` and `public.purge_runs`, copied column for column from b08_03, b08_12 and b08_08. It has b26_01's grants and writer policies on `sources` and `discovery_sources`, and `public.touch_updated_at()` verbatim. Three things are stubs: `private.is_staff` (staff are the test's `sam` and `fran`), `private.purge_source` (only its `paused = true` step and its `purge_runs` insert) and the `_fixtures.psql` helpers `rows` and `try`. The pdmus migration was applied verbatim to one database. A copy without the three fix lines was applied to a second one.

| Check | Before the fix | After the fix |
|---|---|---|
| `supabase/tests/pdmus_music_charts_test.sql`, unchanged | `not ok 11 - each chart table has an all-commands policy` (have 0, want 3), then `ERROR: new row violates row-level security policy for table "discovery_music_charts"` at line 57; the transaction aborts | `ok 1` to `ok 29`, `1..29` |
| The job's own code: `connect_postgres` (sets role `tonightly_discovery`), `run_charts` and `ChartStore`, with the made-up fixture feed and config | `current_user: tonightly_discovery`, then `FAILED: InsufficientPrivilege new row violates row-level security policy for table "discovery_music_charts"` | run 1 `written` (1 chart, 6 entries, 1 feed state); run 2 `unchanged` (ETag 304); run 3 `unchanged` (same bytes, feed-state upsert); run 4 `already_stored`; `purge` removes 1 chart and leaves 0/0/0; run 5 `stopped` and still 0/0/0 |
| The Python test `test_migration_gives_the_job_role_a_policy_on_every_chart_table` | fails (the policy text is not in the pre-fix migration: `grep -c` gives 0) | passes |

So the writer now reads and writes all three tables under row-level security. The fix does what the blocker needs and nothing extra. It adds one `for all` policy per table, `to tonightly_discovery` only, the same as b26_01's writer policies.

## Answers to "Look for"

1. **The fix, and nothing extra:** three lines in the migration's rights loop, one policy per table for `tonightly_discovery`, plus tests and the hand-over. No other part of the migration changed. Findings 2 to 12 are untouched, and the fix makes none of them worse.
2. **Bugs:** none found in the fix.
3. **Tests:** the Python test only reads the migration text. It fails without the fix, but it cannot prove the policy works, as the hand-over says. The SQL checks in 1b do prove it: without the policy, check 11 fails and the bare insert at line 54 aborts the whole test. That was run here, on the stand-in database. Finding 1 lists what 1b does not cover.
4. **Rules:** no names stored (no new columns), no secrets, no personal data (made-up source keys and ids only), no hard-coded paths (the Python test finds the migration from its own file location), no `main` changes, and no AI vendor named in the diff.
5. **The production path as `tonightly_discovery`:**
   - `discovery_music_charts`, `discovery_music_chart_entries`, `discovery_music_feed_state`: grant and policy (now), run end to end above.
   - `sources`: select and insert grant, b26_01 writer policy. `ensure_source` inserts with `returning id`. It worked as the writer.
   - `discovery_sources`: full grant, b26_01 writer policy. `ensure_source`'s `source_ref` update and `purge`'s upsert worked as the writer.
   - The identity sequence on `discovery_music_charts.id` needs no grant: Postgres skips the sequence privilege check for identity columns. Insert as the writer worked.
   - Trigger functions: Postgres does not check EXECUTE on a trigger function when it fires, so the revoked guard and purge functions still run. They are security definer, so their reads of `sources` and `discovery_sources` are not limited by row-level security. `touch_updated_at` only sets `updated_at`. All fired as the writer above: the update in 1b, the guard on the paused source (55000), and the opt-out trigger in `purge`.
   - Foreign-key checks are not limited by row-level security.
   - Alerts go through `AlertBook` (`discovery_alerts`), which b26_01 already covers. The fixture run raised none.
6. **Anon and authenticated rights are unchanged:** compared on both stand-in databases. anon has nothing on the three tables. authenticated has SELECT only, through the staff read policy. The only new rows in `pg_policies` are the three `*_discovery_writer` policies for `{tonightly_discovery}`. `service_role` shows the same rights before and after (it is a member of `tonightly_discovery` from b26_01, and has BYPASSRLS on Supabase anyway). So, by reading, `001_coverage_test.sql` still passes: its checks are on grants to anon and authenticated, which did not change, and on rows seen by anon and the stranger, which a policy for another role does not change.
7. **The new SQL checks on the server:** `set local role tonightly_discovery` works, because `postgres` is granted the role (b26_01). `reset role` returns to the test owner inside the same transaction. pgTAP's `is` and `throws_ok` work under the writer role: its temporary result tables are granted to PUBLIC, and the writer has USAGE on `extensions`. The `pg_policies` check works: `roles = '{tonightly_discovery}'` compares as `name[]`, and `like '%\_discovery\_writer'` escapes the underscores. All column names match the migration. There is no plan count to change: the test uses `no_plan()`. All of this passed on the stand-in database. The run on the real Supabase stack is still owed to the server gate.
