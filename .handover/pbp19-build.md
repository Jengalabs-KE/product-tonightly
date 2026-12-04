Status: finished
Model and effort I ran as: sonnet, high
What I did: Added `SELF_CHECKED`, a second list of five CSV paths, to `ops/tools/opscheck.py`. `validate` skips the unknown-CSV error for them, lets them be missing, and still scans each present one line by line for phone numbers and emails. Any other CSV still fails.
Files changed: ops/tools/opscheck.py, ops/tools/tests/test_opscheck.py, .handover/pbp19-build.md
Wiring files touched: none

Tests run and result:
- `python3 -m unittest discover -s ops/tools/tests`: pass. `Ran 133 tests in 3.735s` / `OK` (12 new tests in `SelfCheckedCsvs`).
- `python3 ops/tools/opscheck.py validate`: pass. `OK: 10 data files checked, 0 problem(s)`.
- Lint/typecheck: the ops package has no lint or typecheck config, and ruff is not installed here. Not run.

Self-check against the brief:
- Each of the five passes `validate`, there or missing: `test_test_folder_passes_with_all_five_missing`, `test_each_listed_file_passes_when_there`, `test_all_five_there_together_pass` (all run on a copy of the real `ops/` in a temp folder).
- A CSV on neither list still fails: `test_csv_on_neither_list_still_fails`, `test_listed_name_in_the_wrong_folder_still_fails` (the list matches exact paths only).
- A listed file with a planted phone number fails: `test_listed_file_with_a_phone_number_fails` (all five files), plus email and header-line cases.
- `validate` passes on the real `ops/`: `test_repo_files_pass` and the command above. No data file was added.

Known limits:
- Only the personal-data check runs on these five files. Their columns are not checked here; the row that adds each file adds its own check.
- The unknown-CSV message now says "add it to SPECS or SELF_CHECKED".

What is left or risky:
- The brief's `git log origin/main | grep "(pex04)"` check finds nothing for pex04. The content is on `main` (head 23b835a): `ops/sources/event-feeds.csv`, its `EVENT_FEEDS` spec and `SPECS` entry came in with commit 2064bc0 (plwplan), not under a "(pex04)" message. I went ahead on that basis. The orchestrator should confirm that pex04 is meant to be merged; if the real pex04 branch (`oracle/pex04-seeds1-mac`) is merged later, its `opscheck.py` edit may need a keep-both merge with this one.
- `main` and `oracle/pbp19` both sit at 23b835a, so this branch is a fast-forward of them.

## Founder said
nothing
