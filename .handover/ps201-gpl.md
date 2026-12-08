Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-b)

What I did: task pdgpl's work, as part gpl of ps201 on ps201's `google_ids.py` (per the held pdgpl note).
The Google place-ID job can no longer cost money and is off until an admin turns it on:
1. Hard stop before any charge: `check_free_request` refuses any call that is not the fixed Text Search URL with
   field mask exactly `places.id` (nothing is sent). A 200 reply carrying any field beyond `id` stops the run and
   keeps nothing from it. A monthly cap (default 5,000, per UTC month, beside the daily cap) stops the run.
   Google lists "Text Search Essentials (IDs Only)" at no charge with no monthly cap; any other field is billed
   at a paid SKU (Places SKU details and the pricing list on developers.google.com, checked 9 Dec 2026).
2. Off by default: migration `20261209230000_ps201_gpl_google_off_by_default.sql` pauses the `google` source.
3. Takedown: `forget` (one place or all) and `google-ids --forget [--place <uuid>]` (no key needed); an opted-out
   source has every Google ID removed on the next run (no call); places under a takedown hold lose their Google ID
   at the start of every run.
4. Its own job: `google-ids --scheduled` prints one status line, uses the day's cap as its limit, exits 0 for no
   key / source off / cap used up, and 3 for a person to look at (403, refused or possibly billed call, network).
README corrected: the IDs-only call is free with no cap, but Google still needs a billing account for the key.

Files changed:
- services/ingest/tonightly_ingest/google_ids.py
- services/ingest/tonightly_ingest/cli.py
- services/ingest/tests/test_google_ids.py
- services/ingest/README.md
- supabase/migrations/20261209230000_ps201_gpl_google_off_by_default.sql (new)
- .handover/ps201-gpl.md

Tests run and result (services/ingest, Python 3.13 venv with the pinned duckdb, psycopg, pytest, ruff):
- `python -m pytest -q tests/test_google_ids.py` with DATABASE_URL on the Mac's local Plansy database
  (supabase_db_tonightly, every database test rolls back): `35 passed, 1 skipped`. The skip is
  `test_db_the_migration_leaves_google_off_by_default`, which runs only where the migration is applied.
- Whole ingest suite without a database: `236 passed, 52 skipped, 1 failed`. The failure is
  `tests/test_osm.py::test_geofabrik_download_replaces_the_old_copy`, which also fails on oracle/ps201 without this
  part: this Mac's data volume is 88% full, so ps201's 80% disk guard refuses the 885-byte fixture download.
  Environment only; it should pass on the server.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- The migration ran inside a rolled-back transaction on the local database: `google` became paused, schedule text set.

Database tests owed (server gate, migrations applied, DATABASE_URL set):
- `cd services/ingest && python3 -m pytest -q tests/test_google_ids.py` (the migration test then runs too).

Known limits:
- `forget` removes rows in `place_external_ids` only. A `google` key in `places.source_ids` (the v0 loader's
  column; this job never writes it) is left; the sync trigger would re-add it only if `source_ids` changes.
- The daily and monthly counts live in `data/google-ids-usage.json`; if the data folder is wiped they restart.
  Restricting the key to the Places API (New) in Google's console is Nilay's further guard (README).
- The scheduler entry (daily `google-ids --scheduled`) is for the jobs table of ps212; not added here.

Task pdgpl: noted on the server that this part carries its work; it needs no part of its own and can close when
ps201 lands.

## Self-check against the brief
(Added by part fix1 on 8 Dec 2026, review round 1 finding 1. All tests are in `services/ingest/tests/test_google_ids.py`.
Tests marked "owed" need a database and were not run by part fix1: they skip without DATABASE_URL and wait for the
server gate. The others ran and passed in fix1: `44 passed` for the non-database tests of this file.)

1. Every call checked before it is sent
   - Fixed URL and field mask exactly `places.id`: `test_the_request_asks_for_the_id_only_biased_to_the_point`,
     `test_a_field_mask_beyond_the_id_is_refused_before_any_call`, `test_another_url_is_refused_before_any_call`,
     `test_check_free_request_passes_only_the_ids_only_call`.
   - A 200 reply with any field beyond `id` stops the run, keeps nothing: `test_a_reply_with_more_than_the_id_stops_and_keeps_nothing_from_it`,
     `test_a_billed_looking_reply_makes_the_run_an_alert`.
   - Monthly cap stops the run: `test_the_monthly_cap_stops_the_run`, `test_the_monthly_cap_names_itself_when_it_binds_first`.
2. Off by default; a paused or opted-out run makes no call
   - Migration pauses `google`: `test_db_the_migration_leaves_google_off_by_default` (owed), `test_db_paused_google_source_is_off` (owed).
   - Paused: no call: `test_paused_google_source_does_nothing`; opted out: no call: `test_opted_out_source_forgets_and_makes_no_call`.
3. Takedown
   - `--forget` and `--forget --place`: `test_forget_needs_no_key_and_place_needs_forget`, `test_db_forget_one_place_or_all` (owed).
   - Opted-out source loses its IDs at the start of the next run, with or without a key:
     `test_opted_out_source_forgets_and_makes_no_call`, `test_held_place_removal_and_opt_out_removal_need_no_key`,
     `test_db_opted_out_source_removes_every_google_id_and_makes_no_call` (owed),
     `test_db_opted_out_source_with_no_key_removes_every_google_id` (owed).
   - A held place loses its ID at the start of each run, also when the source is paused or there is no key:
     `test_held_places_are_purged_at_the_start_of_a_run`, `test_a_held_place_loses_its_google_id_when_the_source_is_paused`,
     `test_db_a_place_under_a_takedown_hold_loses_its_google_id` (owed),
     `test_db_a_held_place_loses_its_google_id_when_the_source_is_paused` (owed).
   - A dry run removes nothing: `test_a_dry_run_removes_nothing`, `test_db_a_dry_run_removes_nothing` (owed).
4. `--scheduled` exit codes
   - No key or source off: exit 0 with a line: `test_scheduled_without_a_key_is_waiting_not_a_failure`,
     `test_scheduled_source_off_exits_zero_and_alert_exits_three`, `test_command_without_a_key_still_removes_and_commits`,
     `test_command_with_no_key_and_no_database_says_removals_could_not_run`.
   - Exit 3 for a person to look: `test_scheduled_source_off_exits_zero_and_alert_exits_three`,
     `test_a_corrupt_usage_file_stops_the_run_and_is_left_alone`.
   - The key is never printed: `test_command_never_prints_the_key`, `test_a_network_error_stops_without_printing_the_key`.
5. Caps held (part fix1, finding 3): `test_two_overlapping_runs_cannot_both_spend_the_cap`,
   `test_each_call_is_on_disk_before_it_is_sent`, `test_a_failing_store_leaves_the_calls_counted`,
   `test_a_failing_transport_still_counts_the_call`.

## Founder said
nothing
