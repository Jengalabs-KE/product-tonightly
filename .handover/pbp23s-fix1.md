Status: finished
Model and effort I ran as: sonnet, medium
What I did: M1: a reply with `remark` or no `osm3s.timestamp_osm_base` is a failed pull (error, exit 3, no load, mark or snapshot). M2: the "may have closed" mark is now a `venue_change` / `closure_permanent` candidate with `place_id`, `match_id` and `evidence.text`. M3: `--accept-drift` needs exactly one `--source` and takes only the count of the last drift record (or within 5% of it).
Files changed: services/ingest/tonightly_ingest/refresh.py, services/ingest/tonightly_ingest/osm.py, services/ingest/tonightly_ingest/cli.py, services/ingest/tests/test_refresh.py, services/ingest/tests/test_refresh_db.py, services/ingest/tests/fixtures/osm_overpass_remark.json (new, made-up venue), .handover/pbp23s-fix1.md
Wiring files touched: services/ingest/tonightly_ingest/cli.py (refuses --accept-drift without exactly one --source, exit 2), services/ingest/tonightly_ingest/osm.py (new `read_complete_elements`, `PartialExtract`; `read_elements` is unchanged, so `cmd_osm` is unchanged)
Tests run and result: `python3 -m pytest tests/test_refresh.py tests/test_refresh_db.py tests/test_osm_cli.py tests/test_osm.py -q -rs` (in services/ingest): pass, "72 passed, 7 skipped". `ruff check` on the five changed Python files: "All checks passed!"
Not run, needs the database (all in services/ingest, with DATABASE_URL set to the local database): all seven tests in tests/test_refresh_db.py, command `python3 -m pytest tests/test_refresh_db.py -rs`. The new ones: test_the_mark_is_a_closure_candidate_a_person_can_act_on, test_publishing_the_mark_closes_the_place_and_makes_no_second_place, test_rejecting_the_mark_leaves_the_place_as_it_was. Already there: test_a_place_already_waiting_is_not_marked_twice (still valid against the new query). Changed: test_a_timetable_run_on_an_old_and_a_new_extract (now stops first, then accepts with one source).
Self-check against the brief:
- Remark / no timestamp gives error, exit 3, no load, mark, snapshot: test_a_partial_overpass_reply_is_a_failed_pull_and_nothing_is_stored (both cases), plus a good baseline kept and the command exit 3. Passed.
- Vanished place written as venue_change / closure_permanent with place_id, match_id, evidence.text: test_the_mark_is_a_closure_the_console_can_publish. Passed.
- Publish closes the place, reject leaves it, no second place: written in test_refresh_db.py against migration b21_01 (admin_publish_candidate venue_change branch, admin_queue_decide). Not run here; checked by reading only.
- Already waiting not marked twice: statement test passed (test_a_place_waiting_as_a_closure_is_not_marked_again); database test not run.
- --accept-drift with no or several sources refused: test_accept_drift_without_one_source_is_refused_and_nothing_runs and test_the_command_refuses_accept_drift_without_exactly_one_source. Passed.
- One source accepts only the last drift record's count or within 5%, either side; no drift record refused: test_accept_drift_takes_only_the_count_the_drift_record_named (900, 945, 946, 855, 854, 400) and test_accept_drift_with_no_drift_record_is_refused. Passed.
Known limits:
- The database tests are unrun. They assume `places.status` becomes `closed_permanently` after `admin_write_place_values` and that the curator set-up copied from services/vendor-import works here.
- `osm` CLI command (`cmd_osm`) still reads a partial reply as complete; it is outside this part.
- A drift record counts only if no good run came after it; an error run in between does not cancel it.
- Old "may have closed" items already waiting as `kind = 'place'` are not touched and are not seen by the new waiting check.
What is left or risky: run `python3 -m pytest tests/test_refresh_db.py -rs` on the server where Docker is. Old `kind = 'place'` mark candidates from earlier runs, if any exist, need a person to reject them.

## Founder said
nothing
