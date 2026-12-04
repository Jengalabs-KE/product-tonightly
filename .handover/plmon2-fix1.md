Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed F1 to F9 in the restore drill, health check, test.sh, README and restore.md, each with a test or a quoted line.
Added tests for the new cases (51 tests now, was 39). Checked the nightly-restore line on a throwaway Postgres.
Files changed: infra/monitoring/backup-drill.sh, infra/monitoring/healthcheck.sh, infra/monitoring/test.sh, infra/monitoring/README.md, infra/monitoring/monitoring.env.example, docs/runbooks/restore.md, .handover/plmon2-fix1.md
Wiring files touched: none
Tests run and result:
- Base (before any change): `bash infra/monitoring/test.sh`: "Result: 39 passed, 0 failed"
- After: `bash infra/monitoring/test.sh`: "Result: 51 passed, 0 failed" (parts 1 and 2 ran on /usr/lib/postgresql/16/bin; part 3 did not run, see limits)
- `bash infra/monitoring/healthcheck.sh --dry-run`: "Dry run finished: 12 checks listed, nothing changed."
- `bash infra/monitoring/backup-drill.sh`: "Dry run finished: 9 steps listed, nothing touched."
- `bash -n` on backup-drill.sh, healthcheck.sh, test.sh: clean.
- Concurrent-writer test with `--snapshot` removed (on a copy in the scratchpad, 3 runs): all 3 gave "FAIL  drill: fresh drill with a certain concurrent write (exit 1, log FAIL, wrote 0 -> 1)". The repo file keeps `--snapshot`; the copy was thrown away.
Self-check against the brief:
- F1 --from-latest with a table that has rows in staging but not in the backup PASSES and names it: test "a table with rows in staging that is missing in the restore PASSES and names the table" (checks log PASS, "LOST", "public.added_after"). Old header, README row and restore.md text changed. DRILL_ALLOWED_ERRORS untouched.
- Cut to 85% still FAILS: test "a backup cut to 85% FAILS (on the pg_restore error alone)" checks the "pg_restore failed" line.
- Fresh drill still fails on a restore error and on a count difference: tests "a pg_restore error outside the allow-list FAILS" and "foreign key ... FAILS" pass; the comparison line is unchanged: `die "restored row counts differ from staging (...)"` in the fresh branch of backup-drill.sh.
- F3 drill line: six new tests (FAIL then NOTRUN = FAIL; PASS then NOTRUN = WARN; NOTRUN then PASS = OK; only NOTRUN = WARN; PASS, NOTRUN, FAIL = FAIL; old PASS plus NOTRUN = WARN; 40-day age rule kept). They read a real drill-log.tsv, not a fixture token.
- F4 backup line: "good old dump with PG_PREFIX=false is SKIP", "just-written partial dump is not FAIL (SKIP)", and the older cut-off dump (touch -d '1 hour ago') is still FAIL. Setting BACKUP_FRESH_MINUTES=10 is in healthcheck.sh and monitoring.env.example. An unchecked file is never written to the backup-verified cache (the cache write only happens on pg_restore exit 0).
- F5: the test now uses a pg_dump wrapper that inserts one row just before the real dump; the test also checks the row was written. Fails 3/3 without --snapshot (pasted above).
- F2/F7 restore.md: new "Case 4. Restore a chosen nightly dump", corrected table, `ls -lt infra/staging/backups/nightly/` added, "it keeps only 7 nightly dumps, so it would delete the oldest good one", drill-log line lists `PASS`, `FAIL` or `NOTRUN`. I read deploy.sh: `rollback --restore-db` uses `ls -1t "$BACKUPS"/*.dump` only (line ~186), so it never sees nightly/. The Case 4 pg_restore line was run on a throwaway Postgres in test.sh: delete rows, restore the nightly dump, rows back, exit 0. Runbook says Case 4 has not been walked on staging.
- F6: README disk, backup and drill rows rewritten; CHECKS text says FAIL for an unreadable dump; the no-dump message reads "no dump found in infra/staging/backups or infra/staging/backups/nightly".
- F8: test "the foreign-key read failing is logged NOTRUN" (shim psql fails on pg_constraint; log says NOTRUN, scratch database dropped).
- F9: dry run now prints `-c "set session_replication_role = replica" -c "insert into auth.users (id) select distinct id from public.users where id is not null on conflict do nothing"`.
- No file outside the list: see `git diff --stat` below in the commit; only the files listed above changed.
Known limits:
- Part 3 of test.sh (the real Supabase image) cannot run in a cloud session (no Docker). It was not run.
- The Case 4 line was tried on plain Postgres 16, not on the Supabase image.
- An unchecked dump (SKIP) older than 48h shows SKIP, not the age WARN, as the brief asked.
- The existing test "a PASS before a NOTRUN" at the end of part 2 now runs one extra fresh drill first, because a FAIL earlier in the log now (correctly) outranks a later NOTRUN.
What is left or risky: nothing. A walk of Case 4 on real staging is still to do (noted in the runbook).

## Founder said
nothing
