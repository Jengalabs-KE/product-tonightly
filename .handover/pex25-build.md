Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Added `python -m tonightly_ingest.city load --city <id|file>` (own module, own `main()`), two city files (Nairobi live, Mombasa draft), the empty discovery-config writer and the `private.city_pack_register` migration.
The dry run reads two saved files, counts inside the city box and writes nothing. Nairobi's old `osm --dry-run` output was recorded first and is byte-for-byte unchanged.
Tests (30 new) run offline; the migration is checked by text only (no database here).

Files changed:
- services/ingest/tonightly_ingest/city.py (new)
- services/ingest/config/cities/nairobi.toml (new)
- services/ingest/config/cities/mombasa.toml (new)
- supabase/migrations/20261206130000_pex_25_city_pack.sql (new)
- services/ingest/tests/test_city.py (new)
- services/ingest/tests/fixtures/city/nairobi-osm-dry-run.expected.txt (new, recorded before city.py existed, own commit eb2b437)
- services/ingest/tests/fixtures/city/mombasa_overpass_sample.json (new)
- services/ingest/tests/fixtures/city/mombasa_overture_sample.ndjson (new)
- .handover/pex25-build.md (new)

Wiring files touched: the migration `supabase/migrations/20261206130000_pex_25_city_pack.sql` (new file, listed). No route, app shell or other wiring file.

Tests run and result:
- `cd services/ingest && python -m pip install -r requirements-dev.txt`: pass.
- `cd services/ingest && python -m pytest -q -p no:cacheprovider`: pass.
  `84 passed, 12 skipped in 0.86s` (the 12 skips are the existing tests that need `DATABASE_URL`; none of mine skip).
- `cd services/ingest && ruff check --no-cache tonightly_ingest tests`: `All checks passed!`
- Migration: not run (no database). Checked by eye twice against the `public.cities` columns in `20261130100100_b08_02_reference_and_people.sql` (slug, name, country, time_zone, currency, bbox, centre, launched; no other table or column is named) and by `grep`. `test_migration_shape` also checks the column names against that file.
- `git diff --stat c22d892..HEAD` shows only the nine files above: no change to `cli.py`, `areas.py`, `overture.py`, `osm.py`, `load.py`, `__main__.py` or any existing test or fixture.
- No GitHub Actions, no `gh workflow`, no CI run.

Self-check against the brief:
- Mombasa dry run prints counts and writes nothing: `test_mombasa_dry_run` checks exit 0, loaded 5 / matched 3 / new 1 / unsure 1, the per-category lines, the config path it would write, the last line `Dry run: nothing written.`, and that the config folder does not even exist afterwards.
- Dry run is offline: `test_dry_run_is_offline` makes `socket.socket.connect`, `psycopg.connect` and `urllib.request.urlopen` fail the test if called, unsets `DATABASE_URL`, and the run still passes.
- Nairobi output unchanged: `test_nairobi_output_unchanged` compares the stdout of the existing `cli osm --dry-run` byte-for-byte with the file recorded before `city.py` existed. `git diff --stat` shows `cli.py` and the other listed files untouched.
- Nairobi through the new command agrees: `test_nairobi_through_city_pack` gets 7 / 3 / 2 / 2 from both commands and checks the old per-category lines also appear in the new output.
- Nairobi's file matches: `test_nairobi_pack_matches` compares box, time zone and currency with `areas.AREAS["nairobi"]`, the discovery config and the discovery fixture.
- Outside the box: `test_outside_the_box`. The Diani bar (south of the box) is in neither the loaded nor the matched/new/unsure numbers; both files report 1 outside.
- Empty discovery config: `test_empty_discovery_config` parses it with `tomllib`; no `[[sources]]`; money caps 0; `zero_spend = true`; `partnership_words = []`; same keys as the discovery files (see Known limits: the fixture file has only `[city]` and `[rules]`, so `[schedule]`, `[spend]`, `[render]` are compared with the real `services/discovery/config/cities/nairobi.toml`).
- Config never overwritten: `test_config_never_overwritten` (hand-edited file keeps its bytes and the command says so; dry run writes nothing).
- Bad file refused: `test_bad_pack` has one case each (south/north, west/east, outside the world, wrong number count, country, lower-case country, unknown time zone, id with capital, id with space, bad currency, bad status), plus missing key and unknown key. `test_bad_pack_file_is_refused_and_nothing_is_written` checks a one-line error, exit 2 and no write, both in dry run and live.
- Missing inputs: `test_dry_run_needs_inputs` (no inputs, one input, missing file: exit 2, clear message, network patched to fail).
- No database URL: `test_no_database_url` (stderr `DATABASE_URL is not set.`, exit 2, no config).
- Determinism: `test_same_output_any_order` (reversed rows in both files give an equal report; config text is the same).
- Nothing personal: `test_fixtures_are_made_up` (every phone holds `000`, every link is `example.com`, every venue name starts "Fixture").
- Migration: `test_migration_shape` (re-runnable `create or replace`, `on conflict (slug) do nothing`, `launched` false, `revoke execute ... from public, anon, authenticated`, `grant execute ... to service_role`, no `update public.cities`, no delete, no alter table).
- Pytest and ruff pass (lines pasted above).
- pex24 was NOT needed. I did not read, import or copy anything from `oracle/pex24`.

Known limits (choices where the brief was silent; each is fixed by a test):
- The discovery fixture file has only `[city]` and `[rules]` (no `[schedule]`, `[spend]`, `[render]`). So those three tables are compared with the real `services/discovery/config/cities/nairobi.toml`. In the worker image only `services/ingest` exists, so those comparisons are skipped there; the rest of the test still runs.
- I did not import the discovery package, so "loads with `discovery.config.load_city`" is checked by key sets and values, not by calling it. The rendered file has the same tables and keys, no sources.
- City files must hold exactly the keys id, name, country, timezone, currency, bbox, status. An unknown key is refused. `status` is `draft` or `live`. Country is two capital letters, currency three capital letters.
- A draft city (Mombasa) can be registered and get its empty config, but a live run that also passes input files to load places is refused (exit 2, nothing written) until its file says `status = "live"`. That makes "Nilay checks the box before any live load (decision 14)" real. A dry run on a draft city is allowed.
- Without `--dry-run`, passing only one of the two input files is refused (exit 2). With both (and a live city), places are loaded with the existing `load.load_places` (Overture) and `osm.load_osm`. That path needs a database and is not run here; its call is tested with the two database functions replaced.
- "Outside the box" counts named going-out venues (OSM) and named places (Overture) that would be shaped but sit outside the box. Rows with no name, no point or not a going-out venue are not counted anywhere.
- The Mombasa box is a draft and the Mombasa fixtures are made up: nothing here says where real places are.
- Overture is read from the saved file twice (inside the box, and worldwide, to count the outside rows). Fine for small files; an extra pass on a large Parquet extract.
- The Dockerfile copies only `tonightly_ingest`, `tests` and `pyproject.toml`, not `config/`. `load_pack("<id>")` therefore finds no file inside the worker image until `COPY config ./config` is added. I could not touch the Dockerfile (off the list).

What is left or risky (server part still open for row `pex25`):
1. Apply the migration on a database built from `supabase/migrations`.
2. Write the pgTAP test `supabase/tests/pex_city_pack_test.sql`: Nairobi row untouched; Mombasa row created with `launched = false` and the right box; a second call creates nothing (`created = false`, same `city_id`); `anon` and `authenticated` cannot call the function.
3. The first real Mombasa places load (`pex62`).
4. Nilay checks the Mombasa box on the map (south -4.12, west 39.58, north -3.95, east 39.75), then sets `status = "live"` in `services/ingest/config/cities/mombasa.toml`.
5. Add `COPY config ./config` to `services/ingest/Dockerfile` (wiring file not on my list) so the city id lookup works in the image.
6. The migration was never run. Points to watch when it first runs: `pg_catalog.pg_timezone_names` lookup for the time-zone check, the `return query` in a `returns table` function, and the centroid cast to geography.

## Founder said
nothing
