Status: finished
Model and effort I ran as: opus, medium

What I did: Built the GeoNames area-names job (own module, own table, kill switch, takedown, weekly refresh,
`cli.py geonames` and `geonames-takedown`) with unit tests, database tests and the README source check.
The terms check found that download.geonames.org/robots.txt disallows every path, so the `geonames` source
ships PAUSED (brief Step 2.1: "ship the source off"). The licence (CC BY 4.0 with credit) allows the use.

Files changed:
- services/ingest/tonightly_ingest/geonames.py (new)
- services/ingest/tonightly_ingest/cli.py (wiring: two commands)
- services/ingest/tonightly_ingest/refresh.py (wiring: `freshness_of`, the same due rule for a job with its own timetable)
- services/ingest/README.md (GeoNames section: source rules read with links and date, credit line, run, takedown, switch)
- services/ingest/tests/test_geonames.py (new, 40 tests, no network, no database)
- services/ingest/tests/test_geonames_db.py (new, 9 tests, skip without a database)
- services/ingest/tests/geonames_fixture.py and tests/fixtures/geonames/geo/* (new, made-up names on test shapes)
- supabase/migrations/20261209113000_pdgeo_area_names.sql (new)
- supabase/tests/pdgeo_area_names_test.sql (new, pgTAP)
- .handover/pdgeo-build.md

Wiring files touched:
- services/ingest/tonightly_ingest/cli.py: added `cmd_geonames`, `cmd_geonames_takedown`, two subparsers, one import.
- services/ingest/tonightly_ingest/refresh.py: `freshness()` now calls new `freshness_of(schedule, ...)`; behaviour unchanged.
- supabase/migrations/20261209113000_pdgeo_area_names.sql: the `geonames` row in `public.sources` (dataset, open, paused),
  tables `area_names` and `area_name_takedowns` (with history), the source-switch trigger, RLS, two private functions.

Tests run and result:
- `python -m pytest -q` in services/ingest (Python 3.12 venv): pass
  `221 passed, 44 skipped in 1.61s` (44 skipped = 35 existing database tests + 9 new ones; no database here)
- `python -m pytest -q tests/test_geonames.py`: `40 passed in 0.39s`
- `ruff check tonightly_ingest tests`: `All checks passed!`
No test was red on the starting commit.

Self-check against the brief:
- Small fixture shapes into allowed area names only, inside Nairobi, with every provenance field: true.
  `test_shape_keeps_allowed_area_names_inside_the_county_only`, `test_shape_drops_other_classes_outside_points_and_holes`
  (stream, hotel, abandoned place, a point in the county's hole, a point outside), `test_every_stored_row_carries_full_provenance`
  (source_id, geonameid, URL, licence, credit, extract version, fetch time, source modified date; no other columns).
- Each name links to the right launch area or none; launch areas never changed: true.
  `test_each_name_links_to_the_right_launch_area_or_none` (earlier area wins, cut boxes), `test_load_links_area_ids_and_never_writes_areas`
  (the fake database fails on any write to areas/places/cities), `test_real_launch_areas_link_each_area_label_point_to_itself`
  (every label point in packages/geo/data/areas.geojson maps to its own launch area, wards to none, Mombasa outside the county).
  DB: `test_the_load_writes_no_areas_or_places_row`, and the pgTAP areas checksum.
- A stopped source makes no request and no write: true. `test_a_stopped_source_makes_no_request_and_no_write` (paused and
  opted_out; the HTTP factory fails if called; no run record, no download folder). DB trigger: `test_a_paused_source_cannot_write_area_names`,
  pgTAP "a paused source cannot add a name" / "cannot change a name" / "an opted-out source cannot add a name".
- An unchanged file is not fetched again; robots refusal or a broken file loads nothing: true.
  `test_an_unchanged_file_is_not_fetched_again` (If-Modified-Since sent, 304, nothing loaded), `test_not_due_within_the_week_makes_no_request`,
  `test_a_robots_refusal_loads_nothing` (only robots.txt was asked for), `test_robots_answer_other_than_ok_or_missing_refuses`,
  `test_a_broken_or_short_file_loads_nothing` (cut zip, short body vs Content-Length, wrong column count, too few rows,
  wrong member name), `test_a_broken_download_does_not_replace_the_kept_copy`, `test_back_off_on_429_and_5xx_then_give_up`.
- A taken-down name stays hidden after the next load: true. `test_takedown_rule_covers_one_id_one_name_or_one_name_on_one_id`,
  `test_a_taken_down_name_stays_hidden_after_the_next_load`; DB: `test_a_takedown_hides_at_once_and_survives_the_next_load`,
  pgTAP "a reload does not bring a taken-down name back".
- A vanished name is marked, not deleted; the drift stop applies: true. `test_a_vanished_name_is_marked_gone_not_deleted`,
  `test_a_name_that_comes_back_is_current_again`, `test_drift_stop_loads_and_marks_nothing`, `test_accept_drift_needs_a_checked_drift_record`,
  `test_weekly_interval`.
- The command prints per-area counts on a fixture: true. `test_command_dry_run_prints_counts_per_launch_area`
  (`geonames --dry-run --input ... --alternates ... --geo-dir ... --min-rows 1`).
- Hand-over says finished and is pushed: this file.

Known limits:
- The source is paused and robots.txt refuses: as shipped, the weekly run never downloads anything. Only a person's own
  download loaded with `--input` (after Nilay unpauses the source) would put names in the table.
- Name matching for takedowns: Python uses casefold, SQL `private.area_name_key` uses lower(); they differ for a few
  non-ASCII letters (for example ß). Both trim and collapse spaces.
- Point-in-polygon is my own ray casting (no geometry library). A point exactly on a ward edge may fall either side.
- The load writes row by row (a few thousand rows for Nairobi; fine at this size).
- "Unchanged" relies on the server's Last-Modified plus a hash of the kept files.
- Takedowns are not yet linked to `public.takedown_requests`; the reason field holds the request reference.

What is left or risky:
- Founder decision: robots.txt at https://download.geonames.org/robots.txt (read 8 Dec 2026, also with curl) is
  "User-agent: * / Disallow: /". Licence pages allow use under CC BY 4.0 with credit. So the source ships paused and
  the job also refuses at run time. Options for Nilay: keep it off; or switch it on and load files downloaded by hand
  with `--input` (still against the spirit of robots.txt for automated runs); or ask GeoNames for permission.
- Database tests for the batched server gate:
  `bash services/ingest/bin/run.sh --pytest tests/test_geonames_db.py` (test_the_source_ships_paused,
  test_a_paused_source_cannot_write_area_names, test_pausing_after_a_load_hides_every_name_and_refuses_updates,
  test_a_takedown_hides_at_once_and_survives_the_next_load, test_a_vanished_name_is_marked_gone_and_hidden_not_deleted,
  test_the_load_writes_no_areas_or_places_row, test_app_users_cannot_write x3), and the pgTAP file
  `supabase/tests/pdgeo_area_names_test.sql` with the repo's usual pgTAP runner. Neither has run yet (no database here).
- Note for the server gate: `bin/run.sh` mounts only services/ingest, so `test_real_launch_areas_link_each_area_label_point_to_itself`
  skips inside the container (it ran and passed here), and the live command needs `--geo-dir` / `INGEST_GEO_DIR` pointing
  at a mounted copy of packages/geo/data/source. Off-limits change needed (not made): in `services/ingest/bin/run.sh`
  add `-v "$here/../../packages/geo/data/source:/geo:ro" -e INGEST_GEO_DIR=/geo` to the docker run.
- Scheduler (ps212, `infra/jobs/`): weekly command `bash services/ingest/bin/run.sh geonames --area nairobi`
  (exit 0 done, skipped or not due; 1 drift; 3 refused or failed). Until the source is unpaused it is a no-op.
- Purge: `private.purge_source` (supabase/migrations/20261130100800_b08_09_data_jobs.sql) does not delete
  `public.area_names` rows. Pausing hides them, but a full purge should also run
  `delete from public.area_names where source_id = p_source` (and its history rows). Not changed here (it would mean
  redefining that large function); a data-rights owner should add it.
- Data-rights / warehouse registries outside supabase/ (if any list every source-tagged table) do not yet name
  `area_names` / `area_name_takedowns`; I did not search or change files outside my list.
- Credit line must be shown wherever these names appear (search results, area pages, open-data credits screen):
  `Area names: GeoNames (www.geonames.org), CC BY 4.0` with a link to https://creativecommons.org/licenses/by/4.0/.
- STATUS.md is not in my file list, so it is not updated.

## Founder said
nothing
