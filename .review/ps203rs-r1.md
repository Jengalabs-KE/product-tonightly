# ps203rs review, round 1

Reviewer: a fresh session that did not write this code. Model: opus (claude-opus-5-5), effort: high.
Diff: `git diff 0d9fafc6...origin/oracle/ps203rs` (16 files, +2213, no deletions). Resolution: `git diff 97a5e141 origin/oracle/ps203rs`.
DRAFT: tests still running.

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261209140300_ps203_place_kinds.sql:180 (with main's `20261209110000_ps2011_01_data_quality.sql:157`) Main's "Sources by area" view counts a place under every source that has a row in `place_field_values`. ps203's job writes its everyday and category moves as `staff` rows there. So once the job runs, the Data quality page shows a `staff` column covering every place the job moved (possibly thousands), though no person touched them. Fix: in `admin_quality_area_sources`, leave out `staff` rows that `place_kinds` wrote (for example skip `staff` values with confidence below 1, the job's mark), or show them as "Plansy sorting"; add a line to the page's note.
2. [minor] apps/admin/test/db/harness.ts:80 Main added `ps2011Migrations()` so the admin DB tests bring their own migration. ps203 has no such entry: `categories.test.ts` needs the ps203 migration already on the shared database. `db-unapply.sh` (and the "without b21" run of `b08-suite.sh`) drops every `private.admin_%` function, which now includes ps203's `private.admin_place_kind_set`, but `db-apply.sh` does not put it back. After an unapply and apply cycle, the place_kinds table and views remain but the staff action is gone, and `categories.test.ts` fails until someone re-runs the ps203 migration. Not caused by the merge (the drop loop was there before), but main's ps2011 entries show the missing one. Fix: add a `ps203Migrations()` step to `Db.open()` after ps2011, and add `*_ps203_*.sql` to `db-apply.sh`; or say in the test header that `db-unapply.sh` removes the staff action.
3. [low] supabase/migrations/20261209140300_ps203_place_kinds.sql Main brought `20261212090000_pp46_01_text_hold.sql`, dated after ps203's file. A database that already has pp46 applied will see ps203 as an out-of-order migration, and `supabase migration up` or `db push` refuse it without `--include-all`. The two migrations share no objects, so the order itself is harmless. Fix: note `--include-all` in the server gate's apply step, or rename the file to a time after 20261212090000.
Tests: (running)
Verdict: minors only
