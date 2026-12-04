# plmon2, review round 1 (done as the fix1 check, Mac seat)

Checked: `git diff 3e2236e0...e3acdc4b` (tip of `oracle/plmon2`), against the nine findings F1 to F9 given in the fix1
brief (the earlier review files are not on main). Reviewer ran as opus, high, on a Mac seat; a fresh session that did
not write the fix. Report only.

```
Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] infra/monitoring/backup-drill.sh:272 With F1, `--from-latest` fails only when the restore has no tables. A dump that restores every table but no rows (a schema-only or emptied dump) now PASSES, with every table printed as a LOST note. Fix: in `--from-latest`, also FAIL when no restored table has rows while staging has rows (or when every staging table with rows is lost), with a test.
2. [minor] infra/monitoring/healthcheck.sh:135-141 The backup line says FAIL only when a `pg_restore: error:` line mentions "input file". A damaged archive that gives another error (for example "could not uncompress data" or "unrecognized data block type") is shown as SKIP "could not check", and turns WARN only after 6 runs in a row. The brief's wording allowed this, but it hides real damage. Fix: once pg_restore has run (any `pg_restore:` line) on a dump older than `BACKUP_FRESH_MINUTES`, any `pg_restore: error:` line is FAIL; SKIP only when pg_restore printed nothing of its own (did not start).
3. [minor] infra/monitoring/test.sh:206-208 "a good old dump with PG_PREFIX=false is SKIP, not FAIL" does not read the good dump. The health check takes the newest file by time (`ls -1t`), and line 202 has just touched the cut-off file, so the case checks the cut-off file under the fresh-dump rule. The behaviour itself is covered by part 1 (`bk1`, an old file with `PG_PREFIX=false`), so nothing is wrong in the code. Fix: remove the cut-off file (or age it past the good one) before this case.
4. [low] infra/monitoring/healthcheck.sh:261 When the dump cannot be checked, the line is SKIP even if the dump is older than `BACKUP_MAX_AGE_HOURS`, so the age warning waits for `SKIP_WARN_RUNS` (disclosed in the hand-over). The age needs no pg_restore. Fix: when unchecked and older than the limit, WARN on age.
Tests: not run here (test.sh pending, server); bash -n and dry runs pass
Verdict: minors only
```

## Round 1 earned (decision 144 (6))

Yes. `.handover/plmon2-fix1.md` maps every "Done when" line to a named test or quoted line, pastes the base and after
results ("Result: 39 passed, 0 failed" then "Result: 51 passed, 0 failed", parts 1 and 2 run, part 3 not run in the
cloud), the dry runs and `bash -n`, the 3/3 failing runs with `--snapshot` removed, and the known limits.

## F1 to F9

| # | Finding | Now | Evidence |
| --- | --- | --- | --- |
| F1 | `--from-latest` fails a good older backup on a table that is newer or was empty | Fixed | LOST is a note under `--from-latest` only (`backup-drill.sh:274`); the fresh branch still dies on any count difference (`die "restored row counts differ from staging (...)"`); header, README row and restore.md text changed; `DRILL_ALLOWED_ERRORS` unchanged; the 85% cut test now also checks "pg_restore failed". See finding 1 for the all-empty dump |
| F2 | restore.md: no case restores a nightly dump; table row wrong; no `ls` of nightly | Fixed | Case 4 added (stop api and worker, keep the broken state, `pg_restore --clean --if-exists` of `nightly/<chosen>.dump`, `deploy.sh deploy --apply`), says it has not been walked on staging; table rows corrected; `ls -lt infra/staging/backups/nightly/` added. `deploy.sh` read-only, untouched |
| F3 | drill line read only the last log line | Fixed | `src_drill_age_cmd` takes the state from the latest PASS or FAIL; NOTRUN gives WARN only after the last PASS with no FAIL after it; only-NOTRUN is WARN; age rule kept. Seven new part 1 cases |
| F4 | backup line FAIL when pg_restore cannot run or the file is still being written | Fixed (see findings 2 and 4) | `unchecked` result gives SKIP; `BACKUP_FRESH_MINUTES=10` in healthcheck.sh and monitoring.env.example; the verified cache is written only on exit 0; the aged cut-off dump still FAILs |
| F5 | concurrent-writer test depended on timing | Fixed | pg_dump wrapper inserts one row just before the real dump; the test checks the row was written; 3/3 fail without `--snapshot` (hand-over) |
| F6 | README rows and CHECKS text out of date | Fixed | `disk`, `backup`, `drill` rows rewritten; CHECKS says FAIL for an unreadable dump; message "no dump found in infra/staging/backups or infra/staging/backups/nightly" |
| F7 | restore.md reasons and drill-log values | Fixed | "it keeps only 7 nightly dumps, so it would delete the oldest good one"; "`PASS`, `FAIL` or `NOTRUN`" |
| F8 | foreign-key read failure logged FAIL | Fixed | `die_norun "could not read the foreign keys of $DB (no restore was tried)"`; new part 2 case with a `psql` shim |
| F9 | dry-run fill line differed from the real statement | Fixed | dry run prints `-c "set session_replication_role = replica" -c "insert into auth.users (id) select distinct id from public.users where id is not null on conflict do nothing"`, as the real call at line 243 sets the same role |

Rules: only the six listed files and the hand-over changed; no secrets, personal data or workflow files; the runbook
has no hand-run `docker compose` line.

## Tests (Mac)

- `bash -n` on backup-drill.sh, healthcheck.sh, test.sh: clean.
- `bash infra/monitoring/healthcheck.sh --dry-run`: "Dry run finished: 12 checks listed, nothing changed."
- `bash infra/monitoring/backup-drill.sh`: "Dry run finished: 9 steps listed, nothing touched. Add --apply to run the drill." (the fill line matches F9)
- Not run: `bash infra/monitoring/test.sh`, pending (server). It uses GNU `date -d`, `stat -c` and `touch -d` and `jq`; the Mac has BSD tools and no `jq`. The builder's run: "Result: 51 passed, 0 failed" (parts 1 and 2). Part 3 (Supabase image) has not run anywhere.
