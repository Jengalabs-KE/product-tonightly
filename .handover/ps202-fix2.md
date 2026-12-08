Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Finding 1: the job now reads a place's sources from source_ids, place_sources and place_external_ids, so a joined place counts as Overture and OSM; the probe is in tests.
Finding 2: the split deletes only the values its merge brought, keeps values other merges into the same keeper copied, and moves an Overture key to the keeper again from a place still merged into it.
Section 5 and 6 of the pgTAP file were corrected (expect 'open', explicit times), and section 8 (two merges onto one keeper) was added.
Files changed: services/ingest/tonightly_ingest/dedupe.py; services/ingest/tests/test_dedupe.py; services/ingest/tests/test_dedupe_db.py; supabase/migrations/20261209140200_ps202_one_record.sql; supabase/tests/ps202_one_record_test.sql; .handover/ps202-fix2.md
Wiring files touched: dedupe.py (PLACES_SQL `sources`) and the ps202 migration (edited in place). osm.py, load.py, README: none.
Tests run and result:
- `python3 -m pytest -q tests/test_dedupe.py tests/test_dedupe_db.py tests/test_load.py tests/test_osm_load.py`: pass, "31 passed, 23 skipped" (database tests skip: no database here)
- `ruff check tonightly_ingest tests`: pass, "All checks passed!"
- pgTAP: not run (no PostgreSQL server in this container).
Findings: 1 fixed (SQL read plus pure-plan tests at 120 m branded and 140 m unbranded). 2 fixed (migration and pgTAP section 8), not run against a database.
Database tests owed: `psql -f supabase/tests/ps202_one_record_test.sql` (or the repo's pg_prove call) on the server gate: sections 5, 6 and the new 8; and `DATABASE_URL=... python3 -m pytest -q tests/test_dedupe_db.py` in services/ingest, new case `test_a_place_joined_to_osm_reads_as_both_sources`.
Self-check against the brief:
- Joined Overture place vs OSM-only, 120 m branded / 140 m unbranded asked, not merged: two cases in tests/test_dedupe.py, pass.
- Job reads a joined place as both sources from the database: test_dedupe_db.py case (written, skipped here).
- Two merges onto one keeper, split the first, OSM case: section 8 (written, not run).
- Overture case (C's values stay, X back to B, Y to A): section 8 (written, not run).
- Keeper's own source values without an outside ID survive: section 8 'website' value (written, not run).
- Section 6 still holds: kept the test, its reload row now has an explicit later created_at.
Condition I chose for finding 2: the loaders delete a place's rows of a source and insert new ones, which get created_at = now(). So after the merge, a source's rows on the keeper whose ID moved back are deleted only if created_at is after merges.created_at and they are not in another active merge's copied_value_ids; the copied ids of this merge are deleted as before. Rows from before the merge stay (the keeper's own values). After the split, if the keeper has no Overture key, place_move_overture_key runs for each place still merged into it (oldest first) until one moves.
Known limits: pgTAP not run here, so the SQL and tests are unchecked against a server. A curator value of a moved source written on the keeper after the merge would be deleted with the other venue's. The Overture key that moves from C to A on the split is not recorded in C's merge log, so a later split of C does not send Y back to C (C's key stays on A). In section 5, setting the reload value's created_at and confidence by update and calling recompute is my reading of the brief's tie note.
What is left or risky: run the database tests at the gate; I used one `sed -i` on a test file for a one-word fix.

## Founder said
nothing
