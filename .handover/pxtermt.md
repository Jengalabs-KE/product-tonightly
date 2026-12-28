# pxtermt: the terms records test runs with the usual command

Status: finished

Ran as: the model set in the brief (not named here, the repository is public), effort medium.

Started from `origin/oracle/pxblock-land` at `c21119746`.

## What changed

One file: `supabase/tests/pxterms_terms_records_test.sql`. The step, the workflow file and the command are unchanged.

- Before: the test read the step's file from outside `supabase/tests`. The runner sees only that folder, so the file ended red after 21 checks.
- Now: it runs the statements that the database recorded when it applied that step (`supabase_migrations.schema_migrations`, version `20261224090000`). There is no copy that could drift from the step.
- One check added, "the step's statements are on record". Without it, a missing record would run nothing and "can run twice" would pass without proving anything.
- The two checks after it are unchanged.

Other test files: none of them proves a step by running it a second time, so there was no pattern to copy. A search of `supabase/tests` for includes, copies, file reads and `../` found one read outside the folder, the line fixed here. The other includes are `_fixtures.psql`, in the same folder.

## Tests

Local database, `supabase test db` (version 3.4.0, as in the workflow file). No GitHub Actions.

Before, all files:

    All 21 subtests passed
    pxterms_terms_records_test.sql (Wstat: 768 (exited 3) Tests: 21 Failed: 0)
    Files=79, Tests=5942
    Result: FAIL

After, on a database rebuilt from all 169 steps, all files:

    All tests successful.
    Files=79, Tests=5945
    Result: PASS

This file alone, with the step broken in a throw-away copy and the database rebuilt from it:

| Break | Result |
|---|---|
| The step cannot run twice | `ERROR: relation "terms_records" already exists`, `Tests: 22`, FAIL |
| A second run changes the sweep | `Failed test 23: "the step can run twice"`, 1/24, FAIL |
| A second run widens the sweep's rights | `Failed test 24: "the sweep's rights are as they were"`, 1/24, FAIL |
| Record removed from the database (no rebuild) | `Failed test 22: "the step's statements are on record"`, 1/24, FAIL |

No test is running. The local database and its service are stopped.

## Done when

- All files green with the usual command: yes, 79 files, 5945 checks.
- Counts in this file: yes.
- Pushed: yes.
- No test running: yes.

## Known limits

- The test runs the step as it was when the database was built. After editing the step, rebuild the database first.
- `services/warehouse/bin/test-db.sh` builds its database with `psql`, which keeps no record of steps. This file was red there before (21 checks, then the missing file) and is still red there (21 checks, then the missing record). `services/vendor-import/bin/test-db.sh` builds and runs the same way (read, not run). Both are outside this task.

## What is left

- If those two side scripts should be green on this file, that is a separate change to them.
