Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-plansy-b; port of the cloud attempt pdovt-build-a1)

What I did: Ported the finished cloud attempt pdovt-build-a1 unchanged (it failed collection only on the brief's file-list glob) and re-ran every test on the Mac, the database tests included. The cloud attempt's work: Overture is now checked weekly and loads only a new release; an unchanged release counts as a good run. The kill switch is read before any request (refresh, overture, osm) and again, locked, inside each load. The Overture loader now skips removed and held places, sets tonightly.source, and pins or holds back a new-ID twin of a taken-down place. OSM can read a Geofabrik .osm.pbf/.osm extract through the same osm.shape rules; a polite downloader (robots.txt, MD5, If-Modified-Since, back-off) is built but **ships off**, because Geofabrik's robots.txt disallows `*.osm.pbf` and `*.md5`. Provenance now includes fetch time and the plan/18 credit lines, and personal OSM tags are dropped.

Files changed:
- services/ingest/tonightly_ingest/switch.py (new): source switch, SourceStopped, gate
- services/ingest/tonightly_ingest/polite.py (new): User-Agent, RFC 9309 robots.txt, back-off
- services/ingest/tonightly_ingest/geofabrik.py (new): download with checksum, extract reader
- services/ingest/tonightly_ingest/load.py: switch, takedown drop, twin pin/hold, tonightly.source, fetched_at, OvertureReport
- services/ingest/tonightly_ingest/osm.py: locked switch read (SourceStopped), venue_tags filter, fetched_at
- services/ingest/tonightly_ingest/overture.py: credit lines (Overture, overturemaps.org; Foursquare notice; AllThePlaces)
- services/ingest/tonightly_ingest/refresh.py: Overture 7/8 days, gate, release probe, `unchanged` and `skipped` states, Geofabrik/Overpass/saved-file OSM
- services/ingest/tonightly_ingest/cli.py: refresh gate and probes, `--osm-fetch`; osm `--fetch` (default geofabrik, Overpass only on request) and switch check
- services/ingest/tonightly_ingest/__main__.py: overture command checks the switch before any request
- services/ingest/config/open-data.json (new): per-source fetch settings; OSM automatic_download false, with the reason
- services/ingest/README.md: weekly command, switch off/on, takedown path, provenance, source rules with links and date
- services/ingest/tests/test_pdovt_sources.py (new, 67 tests), tests/test_pdovt_db.py (new, 7 database tests), tests/fixtures/geofabrik_sample.osm (new)
- services/ingest/tests/test_refresh.py, test_overture.py, test_osm_load.py: updated for the weekly Overture schedule and the new credit line

Wiring files touched:
- services/ingest/requirements.txt: + `osmium==4.0.2` (pyosmium, BSD-2-Clause; it pulls requests, Apache-2.0)
- services/ingest/Dockerfile: + `COPY config ./config`, so a built image has config/open-data.json

Tests run and result (Mac, CPython 3.12.16 venv, osmium 4.0.2; under the heavy lock):
- in services/ingest, `python -m pytest -q`: pass. `248 passed, 42 skipped in 8.21s` (same counts as the cloud run)
- in services/ingest, `ruff check tonightly_ingest tests`: pass. `All checks passed!`
- Database tests on the Mac's local Plansy database (supabase_db_tonightly; every test rolls back, nothing committed):
  `DATABASE_URL=... python -m pytest -q tests/test_pdovt_db.py tests/test_osm_load.py tests/test_load.py tests/test_refresh_db.py`:
  pass, `31 passed in 5.46s` (the 7 new test_pdovt_db.py tests included).
- Full suite with that database: `1 failed, 289 passed`. The one failure is
  `tests/test_hours.py::test_hours_read_from_map_data_carry_the_credit` (`column "day_parts" does not exist`): the
  local database's migrations stop at 20261205130000, older than oracle/pdovt's schema. Not a file this part touches.
- Cloud run baseline before the change: `181 passed, 35 skipped`.

Self-check against the brief:
- Overture due after 7 days; an unchanged release downloads nothing and is a good run: `test_overture_is_checked_weekly_and_late_after_eight_days`, `test_an_unchanged_release_downloads_nothing_and_is_a_good_run` (fake clock and probe; the puller would make everything vanish if called; no apply, no mark; record status ok; not due again next day), `test_a_new_release_is_pulled_once_with_the_probed_name`.
- A stopped source makes no request and no write, and the other runs: `test_a_stopped_source_makes_no_request_and_no_write_and_the_other_runs` (both sources; the puller and probe raise if called), `test_a_switch_flipped_between_download_and_load_writes_nothing` (both sources), `test_both_loaders_refuse_a_stopped_source_before_any_write` (fake connection: only the FOR SHARE switch read), `test_the_overture_command_stops_before_any_request` (live and dry run), `test_the_osm_command_stops_before_any_request` (geofabrik and overpass), `test_the_refresh_command_skips_both_stopped_sources_without_a_request`. All network functions are patched to fail if called.
- The OSM step reads a Geofabrik-style extract into the same places as Overpass: `test_the_geofabrik_extract_shapes_into_the_same_places_as_overpass` (same IDs, fields, points, status, raw_facts and snapshot as osm_overpass_sample.json).
- Unchanged file not downloaded again, bad checksum loads nothing, robots.txt refusal stops the source (fake HTTP): `test_an_unchanged_file_is_not_downloaded_again`, `test_a_changed_checksum_asks_with_if_modified_since_and_a_304_keeps_our_copy`, `test_a_bad_checksum_loads_nothing_and_keeps_no_file`, `test_a_bad_checksum_ends_the_job_as_an_error_with_nothing_loaded`, `test_robots_refusal_stops_the_source_before_the_file_is_asked_for` (uses Geofabrik's real robots.txt from 8 Dec), plus back-off and User-Agent tests.
- A refresh never updates or revives a taken-down place: unit tests `test_the_overture_loader_drops_removed_and_held_places_before_the_upsert`, `test_the_overture_loader_pins_a_certain_twin_and_sends_an_unsure_one_to_a_person`, `test_a_new_id_that_is_certainly_a_removed_place_is_never_new`, `test_the_osm_loader_rule_for_taken_down_places_is_kept`. Database tests (for the server gate) are in test_pdovt_db.py. OSM's database tests for takedowns already exist in test_osm_load.py.
- Every record carries provenance and no personal tag is kept: `test_every_osm_record_carries_provenance_and_no_personal_tag`, `test_every_overture_record_carries_provenance`, `test_personal_and_mapper_tags_are_dropped`, `test_venue_tags_are_kept`, `test_the_file_reader_keeps_type_id_point_and_tags_only`.
- The README names the weekly command, the switch and the takedown path, and the command runs with --dry-run on saved inputs: `test_the_readme_names_the_weekly_command_the_switch_and_the_takedown_path`, `test_the_weekly_command_runs_as_a_dry_run_on_saved_inputs`.
- The hand-over says Status: finished and is pushed: this file, on mac/pdovt-mport-a1.

Known limits:
- The Geofabrik reader skips relations, since a relation's centre needs every member's geometry. Big venues drawn as multipolygons come only through Overpass or Overture.
- A file with no replication timestamp in its header gets version `md5:<12 chars>`, or `local-file` for a hand-saved .osm with no stored metadata.
- The `overture` and `osm` commands, and `refresh --dry-run` with no saved input, now refuse a network pull when there is no database to read the switch from. They print "skipped" and exit 0.
- A new Overture ID held back for review stays held on later runs while its candidate row exists, even after a person decides. This is the same rule osm.py uses: conservative.
- A skipped source is written to runs.jsonl with status `skipped`. This is a local log line only, never a database write, and it does not move the timetable.
- Only the first half of the Overture attribution page was read. Overpass's robots.txt and usage policy were not checked.
- Tests ran on Python 3.12, which matches the container.

What is left or risky:
- **Geofabrik ships off.** https://download.geofabrik.de/robots.txt (read 8 Dec 2026) says `User-agent: *` with `Disallow: *.osm.pbf` and `Disallow: *.md5`. config/open-data.json sets `automatic_download: false`, and the run-time robots check would refuse the download anyway. Until Nilay decides, the weekly job reports OSM as `SKIPPED` and OSM goes stale. His options:
  - (a) a person saves kenya-latest.osm.pbf by hand and runs `refresh --source osm --osm-input <file>`;
  - (b) `--osm-fetch overpass` (an explicit option; the Overpass wiki says the main server is not for heavy commercial use);
  - (c) ask Geofabrik for permission.
  This is a founder decision. I did not pick one.
- Weekly command for the scheduler (ps212): `python -m tonightly_ingest.cli refresh --area nairobi`, inside the ingest container with DATABASE_URL set (e.g. `bash services/ingest/bin/run.sh` with entrypoint `python -m tonightly_ingest.cli refresh --area nairobi`). Exit codes: 0 ok (skipped sources included), 1 drift, 3 a source failed.
- **ps212's places job calls `services/ingest/run-nairobi.sh --refresh`.** That script is not mine to edit. It runs `overture --refresh` (a full re-pull every time, no release check, no run log) and then `cli osm --refresh`. Both now honour the switch and takedowns, and the OSM step now uses Geofabrik by default, so it prints "skipped" while the download is off. Needed change (ps19/ps212 own the file): call `python -m tonightly_ingest.cli refresh --area nairobi` for the weekly job instead.
- Database tests for the batched server gate. Command: `bash services/ingest/bin/run.sh --pytest tests/test_pdovt_db.py tests/test_osm_load.py tests/test_load.py tests/test_refresh_db.py`. New tests in services/ingest/tests/test_pdovt_db.py:
  - test_overture_reload_never_updates_or_revives_a_removed_place
  - test_overture_reload_leaves_a_held_place_alone
  - test_a_removed_place_under_a_new_overture_id_is_not_added_again
  - test_a_paused_overture_source_writes_nothing
  - test_overture_provenance_is_complete
  - test_a_venue_answer_still_wins_after_an_overture_reload
  - test_osm_load_keeps_fetch_time_and_no_personal_tags
  They passed on the Mac's local database (above); the server gate should still run them on a database built from all migrations. No supabase/tests file was added, and no migration was needed: the schema already had the switch triggers, admin_takedown_hold and place_external_ids.
- The Docker image rebuilds on the next run because requirements.txt changed (run.sh hashes it). osmium ships manylinux wheels for 3.12, so it needs no system packages.
- Merge note: refresh.py and cli.py edits are additive (new parameters with defaults). pdwkd/pdgeo/ps201 touching the same functions may need a small hand merge in `run_due`, `_run_one` and `cmd_refresh`.

## Founder said
nothing
