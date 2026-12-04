# pbp23s rev1 hand-over

Status: finished

Model and effort: opus, high. A fresh session; I did not write this code.

Report: `.review/pbp23s-r1.md`. Round 1: 11 findings, 0 blockers, 3 majors, 8 minors. Verdict: fix needed.

Reviewed: `git diff 599bc093...FETCH_HEAD` of `oracle/pbp23s` (35ad5d1). My working tree's `services/ingest` matched it exactly.

## Round 1 earned (decision 144 (6))

1. "Done when" with a test per edge case: the build brief itself is not in the repo, so I checked against the plan row 135.023 "Done when" and the build rules quoted in my brief. Each of the three conditions (counts on a saved old and new extract; nothing deleted; more than 5% off exits non-zero) has named tests, plus tests for the due limits either side, the Wikidata "no importer" report, dry run and a failing source. Earned.
2. Builder ran the touched tests and lint and pasted the output: yes, `51 passed, 4 skipped in 0.39s` and ruff `All checks passed!`, with the 4 database skips named and not counted as passes. Earned.
3. Self-check and known limits: both present and specific, with the risky parts listed. Earned.

## Look for, 1 to 9

1. What the row says and nothing extra: the command does what the row says. `--accept-drift` is extra and can get round the 5% stop for a source nobody checked, at any count (finding 3, major). `--force` only skips the due check; the 5% check still runs. `--dry-run` writes nothing. `--source` narrows the run. `--osm-input`/`--overture-input` are open to a stale file, but only by hand (not raised).
2. Wrong "may have closed" marks: a partial Overpass reply with a timeout `remark` is taken as complete, and a cut under 5% marks the missing venues (finding 1, major). Empty pull: caught by the 5% check. Failed pull: error, nothing marked. Another area: only Nairobi exists and vanished ids come from that area's own snapshot, so no cross-area marks today. Reused Overture release file: same snapshot, nothing vanishes. Run after `--accept-drift`: marks whatever the accepted pull lacks (finding 3). Place still carried by another source: still marked, with the other sources listed (finding 9, minor). Places loaded by the older commands: never compared, the first run is baseline only (finding 7, minor). The mark itself reaches the queue in a shape the person cannot act on (finding 2, major).
3. Order and atomicity: database load and mark commit together; the snapshot is saved after the commit, the run record after that. A failed commit leaves the old snapshot and no good record, so the next run sees the same vanished places; a failed snapshot save after commit is recorded as error and the next run is stopped from marking twice by `ALREADY_WAITING`. A failed run is never the baseline (only `ok`/`accepted` count). Gaps: a half-written `runs.jsonl` line crashes every later run with exit 1 (finding 5); no guard for two runs at once (finding 6); a missing history on another machine skips the 5% check, and a lost run log with a kept snapshot marks with no 5% check (finding 7).
4. SQL against `supabase/migrations/`: read every statement against the tables. `candidates` (kind, fields not null, evidence, source_id not null, match_id, decision 'queued'), `verification_queue` (candidate_id, reason_codes with 'closure' allowed, due_by not null), `place_sources`, `places.listing_status`/`status` values all match. `make_interval(days => 7)`: psycopg 3.3.9 sends 7 as int2 (checked), which Postgres casts up. `= ANY(list)` follows the pattern `osm.py` already uses. No statement looks unable to run. Not run on Postgres: the 4 database tests need the server gate.
5. Nothing is deleted: `refresh.py` issues only SELECT and INSERT. The load paths it calls are the existing ones: `osm.load_osm` deletes only OSM's own `place_field_values` rows before rewriting them (existing behaviour); `load_places` upserts. No place, source or link row is deleted.
6. Exit codes: 0, 1 drift, 2 no database URL (live run only), 3 source failed; one failing source does not stop the others. A drift hides a failure in the code (finding 8, minor). Due limits: 7/30 days inclusive, late strictly after 8/35 days; tests cover one second either side. Counting from `finished_at` slips a daily-timer weekly run past the 8-day limit (finding 4, minor).
7. `cli.py`: only adds the import, `cmd_refresh` and its parser; `osm` and `hours` unchanged; `test_osm_cli.py` passes.
8. Builder's risks: README gap is a doc mismatch (finding 10, minor). Admin screen: it does not show `evidence.note` (the console reads `evidence.text`), and the item cannot be decided as "closed"; this is finding 2 (major), because the person's main path does not work. No daily schedule: the command works by hand; the timetable is not live until a timer exists, and `late` is never shown (finding 11, minor).
9. Rules: no secrets, no real people (fixture venues are fictional, placeholder phone), no hard-coded paths (data folder from `INGEST_DATA_DIR` or the package), no migration, the data folder is git-ignored, only files on the build's list changed.

## Tests run (from `services/ingest`, Python 3.12.3 venv with `requirements-dev.txt`, no Docker, no database)

- `timeout 900 python -m pytest tests/test_refresh.py tests/test_refresh_db.py tests/test_osm_cli.py -rs`: `51 passed, 4 skipped in 0.65s`.
- Not run, needs the database (skipped, `DATABASE_URL not set`): `test_vanished_place_is_marked_may_have_closed_for_a_person`, `test_marking_deletes_nothing`, `test_a_place_already_waiting_is_not_marked_twice`, `test_a_timetable_run_on_an_old_and_a_new_extract_marks_the_vanished_place`. A skip is not a pass.
- `ruff check tonightly_ingest/refresh.py tonightly_ingest/cli.py tests/test_refresh.py tests/test_refresh_db.py`: `All checks passed!`

No code changed. No CI run.

## Founder said

Nothing.
