Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Reproduced the fail (1..443, 468 run). The 25 extras were setup calls (`select pg_temp.write(...)`, `select pg_temp.addev(...)`) that print the text `ok`, which pg_prove counts as a test.
Each of the 25 is now a real check, `is(..., 'ok', 'setup: ...')`, so it is numbered and a failed setup now fails the file. `no_plan()` stays.

Files changed: supabase/tests/pbp_good_for_test.sql; .handover/pbp41b-fixm.md
Wiring files touched: none

Tests run and result:
Database: own database on the local Supabase Postgres (supabase/postgres 17), built with `apps/api/scripts/test-db.sh`, plus pgTAP. Runner: image `supabase/pg_prove:3.36`. Every pg_prove run and database build went through the heavy gate. Both test databases and the throw-away copy are removed.
Command: `pg_prove -h 127.0.0.1 -p 54422 -U postgres -d <db> /tests/pbp_good_for_test.sql`

Before, branch as it is (64 migrations): FAIL
```
Failed -25/443 subtests
/tests/pbp_good_for_test.sql (Wstat: 0 Tests: 468 Failed: 0)
  Parse errors: Tests out of sequence.  Found (94) but expected (95)
Files=1, Tests=468
Result: FAIL
```
Before, with main 395822fd merged, not committed (65 migrations): FAIL, same counts
```
Failed -25/443 subtests
/tests/pbp_good_for_test.sql (Wstat: 0 Tests: 468 Failed: 0)
  Parse errors: Tests out of sequence.  Found (94) but expected (95)
Files=1, Tests=468
Result: FAIL
```
After, branch (the fix): PASS
```
/tests/pbp_good_for_test.sql .. ok
All tests successful.
Files=1, Tests=468
Result: PASS
```

Where the 25 came from (line numbers before the fix): 7 `write` calls at lines 205, 408, 429, 457, 466, 482, 490; 18 `addev` calls at lines 822-826, 837, 845-851, 867-871. None come from main. The fix2 count of 443 counted only numbered `ok N -` lines, so it did not see them.

Self-check against the brief:
- PASS, planned equals run, 0 not ok: the "After" output above.
- No assertion removed or skipped: 468 ok after, 468 counted before (443 real checks plus 25 printed lines). No existing check was edited.
- Whether any of the 25 come from main: no; the two "Before" outputs have the same counts.
- Hand-over finished and committed: this file.

Known limits: The fixed file was not run again with main merged. Main does not change this file or `_fixtures.psql`, and the counts before the fix were the same with and without main. Line 538 is a `write` call with `where false`: it never runs and prints nothing; I left it as it was.
What is left or risky: nothing for this part. The brief's guess about rolled-back subtransactions was not the cause.

## Founder said
nothing
