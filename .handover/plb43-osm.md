Status: finished
Model and effort I ran as: opus, medium

What I did: `osm.py` reads a Nairobi OpenStreetMap extract (one cached Overpass query, or any Overpass JSON file) into the Overture place shape, with ODbL licence, credit, OSM ID, URL and raw tags on every row. `match.py` joins OSM venues to Overture places by name likeness, distance and category fit, with a shared phone or website as extra proof. Unsure joins go to `candidates` + `verification_queue`, never merged. `cli.py osm` loads them and prints loaded, matched, new and unsure. `run-nairobi.sh` runs it after Overture.

Files changed:
- services/ingest/tonightly_ingest/osm.py (new: pull, shape, hours parser, database load)
- services/ingest/tonightly_ingest/match.py (new: matcher)
- services/ingest/tonightly_ingest/cli.py (new: the `osm` command, `python -m tonightly_ingest.cli osm`)
- services/ingest/run-nairobi.sh (runs Overture, then the OSM step with a review file)
- services/ingest/README.md (OSM section, updated "Not here yet")
- services/ingest/tests/fixtures/osm_overpass_sample.json (new, made-up venues only)
- services/ingest/tests/test_osm.py, test_match.py, test_osm_cli.py, test_osm_load.py (new)
- .handover/plb43-osm.md
- No migration. The schema already has everything: `place_sources.source = 'osm'`, the `osm` row in `sources`, `place_field_values` per field and source, `place_external_ids`, `candidates` and `verification_queue`. (The brief's `apps/api/db/migrations/` does not exist; migrations live in `supabase/migrations/`, which I did not touch.)

Tests run and result (Python 3.13 venv with the pinned requirements-dev.txt, plus a local Supabase database from `supabase/migrations`, so the database tests ran and none were skipped):
- `pytest services/ingest/tests`: pass. `49 passed in 0.81s`
- `ruff check tonightly_ingest tests` (ruff 0.17.6, the repo config): pass. `All checks passed!`

Self-check against the brief:
- An OSM fixture loads into the place shape with attribution: true. `test_osm.py::test_osm_fixture_loads_into_place_shape_with_attribution` checks name, point, category, address, phone, hours, licence `ODbL-1.0`, the credit "© OpenStreetMap contributors (ODbL 1.0)", URL, raw tags and version. It also checks that unnamed, non-venue, out-of-box and pointless elements are dropped. `test_osm_load.py` checks the same licence and credit in `place_sources` in the database.
- A venue in both sources becomes one record with both sources kept: true. `test_osm_load.py::test_osm_joins_overture_one_record_per_venue` loads the Overture fixture, then OSM. The rooftop bar is one `places` row with two `place_sources` rows (osm, overture). `place_field_values` holds both sources' names, with Overture's marked current. OSM's hours and Instagram fill the gaps and show. `place_external_ids` has the OSM ID. Overture reloads afterwards still work and file nothing under OSM. Unit tests: `test_match.py::test_exact_match` and `test_near_name_match`.
- Same name 2 km apart stays two venues: true. `test_match.py::test_same_name_two_km_apart_stays_two_venues`; in the database, "Fixture Dance Club" ends as two places (`test_osm_joins_overture_one_record_per_venue`).
- Unsure matches go to the review list, not merged: true. `test_match.py::test_unsure_matches_go_to_review_not_merged` covers 280 m apart, a near name at 120 m, and a hotel against a club. Also `test_chain_with_two_close_branches_goes_to_review`, `test_two_osm_records_cannot_both_take_one_place` and `test_closed_venues` (closed in one source only). In the database: no `place_sources` link, a `candidates` row (queued, with the possible place) and an open `verification_queue` item, with `closure` added for status conflicts. A rerun adds no second entry.
- A dry run on a Nairobi sample prints loaded, matched, new and unsure counts: true. `test_osm_cli.py::test_dry_run_prints_counts` runs `cli.main(["osm", "--dry-run", ...])` on the fixtures and parses `loaded 7, matched 3, new 2, unsure 2` from stdout. It also checks the review file.
- My own tests cover each line above: yes, test names as listed. Also: `test_chain_branch_joins_the_nearest_branch_only`, `test_shared_phone_confirms_a_looser_name`, `test_unrelated_neighbours_stay_apart`, `test_closed_venues_are_kept_as_closed`, `test_closed_osm_venue_alone_loads_as_closed`, `test_opening_hours_parser`, `test_overpass_query_covers_box_and_tags`, `test_fetch_is_one_polite_request_and_cached` (fake network) and `test_dry_run_without_overture_extract_says_so`.
- The hand-over says `Status: finished` and is pushed: this file, pushed on `claude/plb43-osm-a1-45ftuv`.

Known limits:
- **The goal's "about 6,000 Nairobi places searchable in the test database" is not verified here.** This cloud session's network policy blocks overpass-api.de, its mirrors and download.geofabrik.de, so no real Nairobi pull was possible. Only the fixtures were loaded. To run it on jenga-cloud with the database up: `bash services/ingest/run-nairobi.sh` (or add `--dry-run` first). It prints the real counts and writes `services/ingest/data/osm-review-nairobi.jsonl`. The pull is one Overpass request, cached.
- `cli.py` is a separate module (`python -m tonightly_ingest.cli osm`) because the existing CLI is `__main__.py`, which is outside this part's files. So `run-nairobi.sh` calls the container directly for the OSM step, repeating bin/run.sh's network setup. Wiring `osm` into `__main__.py` and `bin/run.sh` would be a small follow-up.
- Tests ran on Python 3.13 in a venv, not in the project's 3.12 Docker image (building the image was not tried here).
- The opening-hours parser reads common forms only (days, times, `off`, `24/7`). Holidays, months and `sunset` give no hours; the raw text is kept.
- On a joined place, Overture's value wins every field both sources give, because Overture carries a confidence and OSM does not. So a place Overture files under `other` stays `other` even when OSM says bar.
- An Overture place that first appears after its OSM twin was loaded as new is not joined (two places until a re-match job exists).
- After a curator merges, publishes or rejects an OSM candidate, reruns skip that OSM ID: the decision stands, and OSM refreshes do not reach it.
- Matching thresholds (150 m / 60 m / 250 m / 500 m, name scores 0.92 / 0.75) are first guesses. Tune them on the real Nairobi review list.

What is left or risky: the real Nairobi load and count (above), and the ODbL share-alike check for any public export of the mixed data (the lawyer review is already in the data plan).

## Founder said
nothing
