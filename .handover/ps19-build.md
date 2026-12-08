Status: finished
Model and effort I ran as: claude-sonnet-5-5, high

Read first: the listed pytest command, run exactly as written, has 1 failure on this server today. The shared local `postgres` database has no `places.day_parts` column. On a database built from this branch's migrations the same tests pass. Staging has NOT been run.

What I did: `bin/run.sh osm|hours|refresh` now reach `cli.py`; `run-nairobi.sh` goes through `run.sh`; new stub-docker test.
Wrote the staging steps in docs/ops/STAGING.md and updated the ingest README.
Fixed `test_city.py`, which could not even be collected under `bin/run.sh --pytest`.

Files changed:
- services/ingest/bin/run.sh
- services/ingest/run-nairobi.sh
- services/ingest/README.md
- docs/ops/STAGING.md
- services/ingest/tests/test_run_sh.py (new)
- services/ingest/tests/test_city.py
- .handover/ps19-build.md

Wiring files touched: none

Tests run and result (all through the heavy gate):
1. `heavy -- bash services/ingest/bin/run.sh --pytest -rs tests/test_osm_cli.py tests/test_city.py tests/test_hours.py tests/test_run_sh.py`: FAIL
   `1 failed, 64 passed, 2 skipped in 68.60s (0:01:08)`
   The failure: `tests/test_hours.py::test_hours_read_from_map_data_carry_the_credit`, `column "day_parts" does not exist`.
2. The same command with `INGEST_DATABASE_URL` set to a private local database (`tonightly_ps19_ingest`, built with `apps/api/scripts/test-db.sh`, 65 migrations, dropped afterwards): PASS
   `65 passed, 2 skipped in 16.32s`
3. `heavy -- bash services/ingest/bin/run.sh --lint`: PASS, `All checks passed!`
4. Extra, because 2 tests skip above: `test_city.py` once with the repo folders mounted read-only and no network: PASS, `38 passed in 1.81s`
Before my `test_city.py` fix, command 1 stopped at collection: `IndexError: 2` at `REPO = HERE.parents[2]`.

Also run, outside the listed tests (nothing touched staging or the shared database):
- Real `bin/run.sh osm` (made-up fixture file, twice) and `hours` on the private database. First run `new 7`, second run `refreshed 7`.
- `overture --dry-run` and `osm --dry-run` on public data, no database: Overture 57,837 places; OSM `loaded 3,630, matched 968, new 2,266, unsure 396`.

Self-check against the brief:
- `osm --area nairobi` runs the cli.py osm command with the given database: `test_cli_commands_reach_cli_py[osm]`, and the real run above.
- `hours --area nairobi` runs the hours command: `test_cli_commands_reach_cli_py[hours]`, and the real run above.
- `overture --area nairobi` still runs the Overture import: `test_overture_still_uses_the_image_entry_point`.
- `run-nairobi.sh` runs Overture then OSM through `run.sh`, with `--dry-run`/`--refresh` to both: `test_run_nairobi_runs_overture_then_osm`, `test_run_nairobi_passes_dry_run_and_refresh_to_both`.
- STAGING.md gives the exact commands with no secret: read through; section "OpenStreetMap hours and phones". The only password text is:
  `read -rs -p "Staging database password: " PGPW; echo`
  `export INGEST_DATABASE_URL="postgresql://postgres:${PGPW}@supabase_db_tonightly:5432/tonightly_staging"`
- Hand-over says staging has not been run and gives the commands: below.

Known limits:
- Two migration tests in `test_city.py` skip under `bin/run.sh --pytest`, which mounts only services/ingest. They still run in a full checkout.
- Two parsers remain (`__main__.py` for overture, `cli.py` for the rest). Merging them means editing `cli.py`, which is off limits, so `run.sh` routes instead.
- While a run is going, the database URL and password show in the server's process list (`docker run -e DATABASE_URL=...`). Overture already did this.
- `run-nairobi.sh --db-url X` still reaches only the Overture step, as before. Use `INGEST_DATABASE_URL`.
- The staging check, backup and undo commands in STAGING.md (steps B, D and undo) were not run.

What is left or risky:
- Staging has NOT been run.
- Know this before running: besides matching hours and phones, the load ADDS about 2,266 new places to staging and about 396 items to the review queue (due in 7 days).
- The data plan lists OpenStreetMap as lawful. The ingest README still notes a lawyer check (ODbL share-alike) before any public export of the mixed database.
- The shared local `postgres` database is behind on migrations, so ingest database tests can fail there for any branch. I did not reset it: other sessions use it.
- Commands for the seat (after this branch is merged; on jenga-cloud, repo folder, one shell; details in docs/ops/STAGING.md):

```bash
read -rs -p "Staging database password: " PGPW; echo
export INGEST_DATABASE_URL="postgresql://postgres:${PGPW}@supabase_db_tonightly:5432/tonightly_staging"
unset PGPW
echo "${INGEST_DATABASE_URL##*/}"    # must print: tonightly_staging

docker exec supabase_db_tonightly psql -U postgres -d tonightly_staging -tAc "select count(*) from public.places where source_ids ? 'overture'"    # about 57,837; stop if 0

bash services/ingest/bin/run.sh overture --area nairobi --dry-run
bash services/ingest/bin/run.sh osm --area nairobi --dry-run

mkdir -p infra/staging/backups
docker exec supabase_db_tonightly pg_dump -U postgres -Fc -n public -n private -n pseudo -n ranking -n wh_export -n staging_ops -d tonightly_staging > infra/staging/backups/before-osm.partial && mv infra/staging/backups/before-osm.partial infra/staging/backups/tonightly_staging-before-osm.dump
ls -lh infra/staging/backups/tonightly_staging-before-osm.dump    # must exist and not be empty

bash services/ingest/bin/run.sh osm --area nairobi --review-file data/osm-review-nairobi.jsonl
bash services/ingest/bin/run.sh hours --area nairobi
unset INGEST_DATABASE_URL
```

## Founder said
nothing
