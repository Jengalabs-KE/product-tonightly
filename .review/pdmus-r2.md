# Review: pdmus (music charts), round 2

Reviewed: the fix diff only, `git diff fa9e7421 f5d4ccfd` (merge of part fix1; 4 files, 68 added lines), on `oracle/pdmus` at f5d4ccfd. Also read: `.review/pdmus-r1.md`, `.handover/pdmus-build.md`, `.handover/pdmus-fix1.md`, the whole migration `20261209112000_pdmus_music_charts.sql`, the writer role section of `20261203121000_b26_01_discovery_live.sql`, `ChartStore` in `charts.py`, `connect_postgres` in `db.py`, and `001_coverage_test.sql`. Reviewer: a fresh session that did not write this code.

Status of this file: first draft, written before the test run. It is updated below once the tests have run.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] supabase/tests/pdmus_music_charts_test.sql:53-77 Section 1b checks insert, read and a plain update as `tonightly_discovery`, but not the two other things the job does as that role: `ChartStore.save_feed_state` (an `insert ... on conflict do update`, which needs the policy for insert, select and update) and `ChartStore.purge` (deletes). The `for all` policy covers both, so nothing is broken today. Also, the paused-source `throws_ok` (line 73) passes with or without the new policy, because the guard is a BEFORE trigger and fires before the row-level check; it proves the guard holds for the writer, not that the policy exists. Fix (optional): as the writer, run the feed-state upsert and one `delete from public.discovery_music_chart_entries where source_id = 'music:t2:ke'`, and check the row counts.
Tests: pending
Verdict: minors only (pending tests)
