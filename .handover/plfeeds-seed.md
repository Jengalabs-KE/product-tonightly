Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high

What I did: `ops/tools/collections_load.py` reads the 12 entries in collections.toml, checks every field (a bad entry is refused by its id), and loads them into a local or test database as unpublished collections with `items = []`.
It reads first and writes only what differs, in one transaction, so a second run writes nothing; `--dry-run` reads and prints the plan. It refuses a non-local URL without `--staging`, has no production option, and never writes a venue.
Tested with a fake connection (35 tests in all) and against a real throwaway Postgres 16 on a unix socket (6 of them).

Files changed:
- ops/tools/collections_load.py (new)
- ops/tools/tests/test_collections_load.py (new)
- .handover/plfeeds-seed.md

Tests run and result:
- python3 -m unittest discover -s ops/tools/tests: pass
    Ran 53 tests in 2.321s
    OK
  (18 old opscheck tests + 35 new; the 6 `RealPostgres` tests ran, they are skipped only where no Postgres server program is installed)
- python3 ops/tools/opscheck.py validate: pass
    OK: 8 data files checked, 0 problem(s)
  (`python3 ops/tools/opscheck.py` with no command prints usage and exits 2; it needs a command, so I ran `validate`.)

Self-check against the brief:
- All 12 collections load as unpublished with their rules: `TheLoad.test_all_12_load_unpublished_with_their_rules` (fake) and `RealPostgres.test_loads_12_unpublished_empty_then_a_second_run_changes_nothing` (real database: 12 rows, 0 published, 0 with items; kind, size, re-check days, publish date and the first `must` rule read back for `friday-westlands`). `ReadTheFile.test_the_real_file_gives_12_complete_definitions` checks the real toml.
- A second run changes nothing: `TheLoad.test_a_second_run_changes_nothing` (no second write call) and the real-database test (a hash of every row, `updated_at` included, is identical after the second run).
- No venue is ever written: `NoVenueIsEverWritten` (4 tests: the SQL has no `place_id`, no `published = true`, no delete/drop/alter; every insert uses `'[]'::jsonb, false`; `items` and `published` are never in an update's SET list; a title with quotes cannot break out), `test_the_loader_leaves_items_a_curator_added`, and `RealPostgres.test_curator_work_survives_a_reload` and `test_only_the_two_tables_get_rows_and_no_venue_table_is_touched` (items a curator added are kept, a published collection is untouched, `places` stays empty).
- A non-local URL without --staging is refused: `TheDatabaseGuard.test_non_local_without_staging_is_refused` (8 URLs, including `?host=`, `?hostaddr=` and a second host in a list that try to get round the check), `test_main_refuses_before_any_database_call` (exit 2, `PsqlStore` is never created) and `RealPostgres.test_a_non_local_url_without_staging_is_refused_by_main`. With `--staging` a remote test host is allowed; a name that looks like production (`prod`, `production`) is refused even then.
- A toml entry with a missing field is refused with its id: `ReadTheFile.test_missing_field_is_refused_with_its_id` (5 fields on `rooftops`), `test_missing_id_is_named_by_position`, `test_bad_values_and_duplicates_are_refused`, and `test_main_refuses_a_bad_toml_with_the_id_and_does_not_connect` (exit 2, `day-pass` named, no connection). Checked before the database is touched.
- Tests cover each line: names above.
- Hand-over says Status: finished and is pushed.

Known limits:
- DECISION FOR NILAY'S MAC: `public.curated_collections` has only city, occasion, title, items and published. It has no columns for kind, size, rules, re-check days or publish date, and I may not add a migration here. The loader keeps those in a side table, `ops.collection_definitions` (one row per collection, FK to `curated_collections` with `on delete cascade`, RLS on, no policies, so only the service role reads it). The loader creates it only when you pass `--create-definitions-table` (`--dry-run` prints the SQL). A migration should adopt this table, or you may prefer other columns on `curated_collections`; the DDL is the `DEFINITIONS_DDL` constant. The beta console and the feed do not read it yet.
- Collection ids are `uuid5` of the toml id with a fixed namespace, so they are the same in every database. They differ from the `c0NN` fixture ids that `packages/ranking/scripts/load-fixtures.ts` uses for its own made-up collections; both sets can sit in one database.
- It needs the `psql` program (no Python database driver is installed). The URL alone decides the server: `PGHOST`, `PGSERVICE` and similar are dropped from psql's environment, and only a few URL options are allowed. The password is on psql's command line, which other users on the same machine can see.
- `--staging` cannot tell staging from production by itself. The only guard is a host-name pattern (`prod`, `production`), which is a backstop and not proof.
- The collection must be unpublished to be updated; a published one is reported as `skip_published` and left alone, even if the toml changed.
- An unpublished collection a curator edited (title, occasion) is reset to the toml on the next run; its items are kept.
- The city (`--city`, default `nairobi`) must already exist; the loader never creates one. Collections already loaded under a different city are not moved.
- The integration tests use a minimal copy of `cities` and `curated_collections`, not the full migrations (those need the Supabase roles and extensions).

What is left or risky: the `ops.collection_definitions` decision above (a major-sounding question for the Mac, not a bug). Nothing else.

## Founder said
nothing
