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

## Founder said
nothing
