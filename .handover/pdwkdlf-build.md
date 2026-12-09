Status: finished
Model and effort I ran as: sonnet, high
What I did: Listed `wikidata.py` in `PYTHON_NETWORK_FILES` (open CC0 data, no fee, source ships paused).
Renamed the Wikidata migration with `git mv` to `20261209112100_pdwkd_wikidata_source.sql`; the SQL is unchanged.
Updated the three references to the old name (ingest README, `test_wikidata.py`, a comment in `wikidata.py`).
Files changed:
- services/agents/src/guardrails/cost-map.ts
- supabase/migrations/20261209112000_pdwkd_wikidata_source.sql -> 20261209112100_pdwkd_wikidata_source.sql (rename, 100% similar)
- services/ingest/README.md
- services/ingest/tests/test_wikidata.py
- services/ingest/tonightly_ingest/wikidata.py
- .handover/pdwkdlf-build.md
Wiring files touched: the migration rename only
Tests run and result:
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  54 passed (54)`.
- `python3 -m pytest -q tests/test_wikidata.py -k the_migration_ships` (in `services/ingest`, throw-away venv outside the repo with `requirements-dev.txt`): pass. `1 passed, 35 deselected in 0.43s`.
- `bash services/ingest/bin/run.sh --pytest tests/test_wikidata_db.py`: NOT run. Database test owed on the server (see Known limits).
Self-check against the brief:
- `wikidata.py` listed in `PYTHON_NETWORK_FILES`: yes (cost-map.ts line 188); the cost-map test passes (54/54), including the check that matches the Python code on main.
- Migration is `20261209112100_pdwkd_wikidata_source.sql`, old file gone, SQL unchanged: `git diff -M --stat` shows the rename with 0 changed lines.
- No reference to the old name left: `git grep -n 20261209112000 -- services supabase tests` prints nothing; `the_migration_ships` passes.
- Source still ships paused: `the_migration_ships` passes (SQL not touched). The full database test was not run.
- Hand-over says `Status: finished` and is pushed: yes.
Known limits: Database test owed on the server. This session has Docker installed but no running daemon (`failed to connect to the docker API at unix:///var/run/docker.sock`), so `pnpm db:start` and `test_wikidata_db.py` could not run. I did not work around it. The SQL is byte-identical to the file that passed on `oracle/pdwkd`; only the file name changed. The cost-map test run also printed a pnpm warning about ignored esbuild build scripts; it did not affect the result.
What is left or risky: Run `test_wikidata_db.py` on the server before merging. Check the migration order is still valid against main (112100 sorts after 112000 music-charts and before 20261212090000).
Blocked on (only if blocked): n/a

## Founder said
nothing
