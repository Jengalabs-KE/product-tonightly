Status: finished
Model and effort I ran as: sonnet, high
What I did: Added `services/ingest/tonightly_ingest/refresh.py` and one command, `python -m tonightly_ingest.cli refresh`. It runs what is due (OSM every 7 days, Overture every 30, Wikidata every 30 but reported "no importer yet"), counts added, changed and vanished against the last run, and writes a run record.
A place that vanished from a new extract goes to a person as "may have closed" (a `candidates` row plus a `verification_queue` item with the `closure` reason). Nothing is deleted. A place count more than 5% off the last accepted run stops the run (nothing loaded or marked) and exits non-zero.
No migration: the run record is a file in the data folder, the mark uses the existing queue.
Files changed: services/ingest/tonightly_ingest/refresh.py (new); services/ingest/tonightly_ingest/cli.py (one `refresh` command, wiring); services/ingest/tests/test_refresh.py (new); services/ingest/tests/test_refresh_db.py (new); services/ingest/tests/fixtures/osm_overpass_new.json (new, made-up venues); .handover/pbp23s-build.md
Wiring files touched: services/ingest/tonightly_ingest/cli.py
Tests run and result (Python 3.12 venv with requirements-dev.txt, no Docker, no database):
- `python -m pytest tests/test_refresh.py tests/test_refresh_db.py tests/test_osm_cli.py -rs`: pass. `51 passed, 4 skipped in 0.39s`. The 4 skips are the database tests (`DATABASE_URL not set`), not counted as passed.
- `ruff check tonightly_ingest/refresh.py tonightly_ingest/cli.py tests/test_refresh.py tests/test_refresh_db.py`: `All checks passed!`
Not run, needs the database (run from `services/ingest` with `DATABASE_URL` set, for the server's batched database gate):
- `python -m pytest tests/test_refresh_db.py -rs` (4 tests):
  - `test_vanished_place_is_marked_may_have_closed_for_a_person`
  - `test_marking_deletes_nothing`
  - `test_a_place_already_waiting_is_not_marked_twice`
  - `test_a_timetable_run_on_an_old_and_a_new_extract_marks_the_vanished_place`
  The SQL in `refresh.py` (FIND_VANISHED_PLACES, ALREADY_WAITING, INSERT_MARK_CANDIDATE, INSERT_MARK_QUEUE) has not run against Postgres. I checked column names and the `closure` reason code against the migrations by reading them only.
Self-check against the brief:
- Added, changed and vanished counts right on a saved old and new extract: `test_added_changed_vanished_counts_on_saved_osm_extracts` (old = `osm_overpass_sample.json`, new = `osm_overpass_new.json`: 3 added, 2 changed, 2 vanished, with the exact ids); a second test does it for Overture. Pass, no database.
- Runs only what is due: `test_due_dates_either_side_of_each_limit` (12 cases, fixed clock: one second either side of 7, 8, 30 and 35 days for OSM, Overture and Wikidata) and `test_runs_only_what_is_due`. Pass.
- A run writes a run record: `test_first_run_writes_a_run_record_and_a_baseline` and `test_run_record_after_a_change_has_the_counts_and_the_mark`. Pass.
- A vanished place is marked "may have closed" for a person: `test_a_vanished_place_is_sent_to_a_person_as_may_have_closed_and_nothing_is_deleted` (pass; checks the statements sent through a recording stand-in). The database form is `test_vanished_place_is_marked_may_have_closed_for_a_person`: not run, needs the database.
- Nothing is deleted: the same stand-in test asserts no DELETE, UPDATE, TRUNCATE or DROP and no insert into `places`. The database form is `test_marking_deletes_nothing`: not run, needs the database.
- A count more than 5% off exits non-zero: `test_exit_code_either_side_of_five_percent` (1049, 1050 and 951, 950 give 0; 1051 and 949 give 1), `test_a_count_more_than_five_percent_off_stops_the_run_and_exits_non_zero`, `test_first_run_with_no_last_count_exits_zero`, and three command-line tests (`test_command_*`) on the real `cli.main`. Pass.
- Hand-over says `Status: finished` and is pushed: yes.
Known limits:
- Wikidata: there is no importer. It is reported "due, but there is no importer yet; not run", writes no record and stays due. Not built.
- The "count" checked is the number of places in the pulled extract for the area, against the last accepted run's number for the same source and area. Exactly 5% passes. A last run of zero places only accepts another zero.
- A run stopped for drift is recorded as `drift` and is not the new baseline. If the real count has moved more than 5%, a person checks it and runs `--accept-drift`. This flag is not in the plan row; I added it because without it a real change would block the timetable for good.
- The first run has no old snapshot, so it only sets the baseline: added = every place, vanished = 0. Places loaded by the older `osm` and `overture` commands before the first timetable run are not compared.
- Vanished means "no longer in this source's extract". For OSM this includes a venue whose tags changed so it no longer counts as a going-out venue. A person decides, so the wording is "may have closed". The evidence lists the place's other sources.
- A place that is a staff-removed place or already `closed_permanently` is not sent to a person. A place already waiting is not sent twice.
- The run record is `data/refresh/runs.jsonl` and snapshots are `data/refresh/<source>-<area>.snapshot.json` in the git-ignored data folder. They live on whichever machine runs the command. A run on another machine has no history.
- Timing: "due" is 7 days for OSM and 30 days for Overture and Wikidata since the last accepted run. "Late" is past 8 and 35 days. The command reports `late` internally, but only `due` changes behaviour; nothing alerts yet.
- The command does not run itself. Something on the server (a cron job or systemd timer) must call it daily; that is not in this row.
- The OSM pull is one Overpass request per run, as before. Overture pulls only when its latest release is new to the data folder.
What is left or risky:
- `services/ingest/README.md` still says "Places that drop out of a new Overture release are not yet marked; `last_seen` shows it" and has no `refresh` section. I did not touch it (outside this part's files). Change: replace that bullet with "Places that drop out of a new extract are sent to a person as 'may have closed' by `python -m tonightly_ingest.cli refresh`; nothing is deleted", and add a short "Open data timetable" section naming the command, its options (`--source`, `--force`, `--dry-run`, `--accept-drift`, `--osm-input`, `--overture-input`) and the exit codes (0 fine, 1 count drifted, 2 no database URL, 3 a source failed).
- The staff review screen has not been shown a `may_have_closed` item. It sits in `verification_queue` with reason `closure` and the words are in `candidates.evidence ->> 'note'`. Someone should check the admin queue shows that field for items with no `match` evidence.
- The 4 database tests have never run. Run them on the server before relying on the mark.
- The server needs a daily schedule for the command (not in this row).

## Founder said
nothing
