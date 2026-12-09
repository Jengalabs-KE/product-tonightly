Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Built my own database `tonightly_pdwmclf` from main b86e9f51's 69 migrations, ran the Commons tests, found one real failure and fixed the test.
The cause is a wrong assertion in the test, not `ObjectInUse` and not a trigger: `rows()` returns the photos of every source on the place, but the test expected none, after it had put in a photo from another source on purpose.
The assertion now says exactly what the test name says: Commons photos and provenance are gone, and only the other source's photo is left. Dropped my database afterwards.
Files changed: services/ingest/tests/test_commons_db.py; .handover/pdwmclf-build.md
Wiring files touched: none
Tests run and result:
- Before the change: `heavy -- env INGEST_DATABASE_URL=postgresql://postgres:postgres@supabase_db_tonightly:5432/tonightly_pdwmclf bash services/ingest/bin/run.sh --pytest tests/test_commons_db.py -rs`: FAIL, `1 failed, 7 passed in 2.24s`. The failing test was `test_a_venue_takedown_acts_at_once_while_paused_and_leaves_other_sources_alone`, at line 218: `assert ([('link_only', 'https://example.invalid/other.jpg', 'Other', 'CC0-1.0', 'overture')], []) == ([], [])`. The takedown itself worked: the line 217 count assertion (`photos_removed: 1, provenance_removed: 1`) passed.
- After the change (run twice, the second time after the lint fix): same command: pass, `8 passed in 1.97s`; `-rs` printed no skip lines, so nothing was skipped.
- `heavy -- bash services/ingest/bin/run.sh --lint`: first run failed on E501 (line 124 > 120, my new line); fixed by splitting the line; second run: pass, `All checks passed!`
Self-check against the brief:
- Commons tests pass with nothing skipped on a database built from b86e9f51: yes, `8 passed`, no skip lines in `-rs`. The test that could skip (no other active source) ran, because the migrations give an `overture` source.
- Hand-over shows the result before the change and the real cause: yes, above.
- No assertion weakened, no product or migration file changed: `git diff --stat ff4cb64b` lists only `services/ingest/tests/test_commons_db.py` and this hand-over. The changed assertion is stricter: it now names the one row that must remain (the other source's photo, with that source's key) instead of only being wrong. The assertion at the end that the other photo's id still exists is unchanged.
- Source still ships paused: `test_source_is_created_paused_and_a_paused_run_writes_nothing` is one of the 8 passing tests.
- This hand-over is `Status: finished` and committed.
Known limits:
- The `ObjectInUse` / "pending trigger events" error from the report did not appear on this branch. There is no `ALTER TABLE` in `test_commons_db.py`, as the brief expected. The report probably described a different test (the YouTube file, handled by another task).
- The test picks the other source with `ORDER BY key LIMIT 1` among unpaused sources other than Commons. It needs at least one such source, or it skips by design. `overture` is there on a database built from main's migrations, so it does not skip.
- The server gate was busy: each heavy command waited between 32 s and about 10 minutes for a slot. The first database-build call hit my 10-minute timeout while still waiting for a slot; it had not started, so I ran it again in the background.
What is left or risky: nothing
Docker: `supabase_db_tonightly` was already running and was used as it was (not stopped, reset or restarted).

## Founder said
nothing
