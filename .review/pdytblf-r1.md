# Review: pdytblf, round 1

Reviewer: fresh cloud session, opus (claude-opus-5-5), effort high. Did not write this code.
Diff reviewed: `0864125713c742aa523275260dca800d5953ff5f..oracle/pdytblf` (`e918a429`).

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/ingest/tests/test_youtube_db.py:39 `make_db` turns `commit` into a no-op, so no database test reaches a real `COMMIT`. Nothing asserted on the real commit before, so no check was lost, but the hand-over's "the commit calls in cmd_run are still covered, as no-ops" overstates it: the "ledger is kept when a paused source stops the save" path (`youtube.py:598-603`, where `save()` rolls back) is not checked on a real database. Commit order is still checked with the fake database (`tests/test_youtube.py:461-483`) and `YoutubeDb.commit` is one line, so the limit is acceptable. Suggested fix (later): say so in the module docstring, or add one test where `commit` becomes a `SAVEPOINT`/`RELEASE` pair so that path is checked without leaking rows.
2. [minor] services/ingest/bin/run.sh:26 (outside the diff, follow-up) the old version of this test file commits its set-up and leaves the YouTube source **unpaused** (`youtube_data_api`, `paused = false`), plus places, counts and 80 ledger rows, in whatever database it ran against; run.sh's default is the shared stack database `postgres`. I reproduced this on the base commit. The fix stops it from now on, but any database the old test ran against (for example the pdytb server gate, if it used the default) may still hold an unpaused YouTube source. Requests stay blocked by the shipped verdict, so no call is made. Suggested fix: on the server, run `select key, paused from public.sources where key = 'youtube_data_api'` on each database the old test touched, and re-pause or drop it there.
3. [low] services/ingest/tests/test_youtube_db.py:1-2 the module docstring still says "Owed to the server gate: not run in the build session" (now run and passing) and names `DATABASE_URL`, while the run instruction sets `INGEST_DATABASE_URL` (run.sh maps one to the other). Suggested fix: drop the "owed" sentence and name the variable the run sets.
Tests: pass
Verdict: minors only

## What was checked

- Scope: `git diff --stat` base..branch shows only `services/ingest/tests/test_youtube_db.py` (+12 -2) and `.handover/pdytblf-build.md`. No product code, no migration, no `main` change.
- Assertions weakened: **no**. The diff touches only lines 36-44 (new `make_db`, `setup` uses it), 88 (`YoutubeDb(db_conn)` to `make_db(db_conn)`) and 288-290 (comment and `set constraints all immediate`). Every assert is unchanged: lines 90, 93, 95, 107, 116-130, 142-143, 163-164, 209-216, 227-234, 243, 253-258, 271-276, 304-306, 319-328, 336-337, 348-353.
- Delete-blocked test: the four counts are still stored (line 287) before the triggers are switched off and the blocks are set (291-303), and it still asserts `ydb.delete_blocked() == 3` (304) and that the fine place keeps its row (305).
- `set constraints all immediate` (line 290): it fires the one deferred trigger the schema has (`places_b27_check_new`, `20261203122700_b27_01_vendor_import.sql:220-222`) now instead of at a commit that never comes. It makes the test stricter, not looser (before, that check never ran in this test at all). It lasts only for this test's own transaction (one connection per test, rolled back in `conftest.py`). The product does no `ALTER TABLE` at run time, so it hides no product problem.
- Source stays off: `test_source_is_created_paused_as_a_feed_and_never_unpaused` still asserts a new source is paused, a `feed`, `public_page` (lines 90, 93), and that a later `ensure_source` leaves the founder's switch alone (95). `ENSURE_SOURCE` in `youtube_db.py:32-36` still inserts `paused = true`.
- Docstring "everything is rolled back": now true. Every test builds its database object through `make_db` (directly or via `setup`); `record_call` uses the test connection (no URL, so no autocommit ledger connection); the SQL functions called (`youtube_delete_blocked`, `purge_source`) cannot commit; `save()`'s own `rollback` only discards. After two runs the database held 0 places, events, counts, ledger rows and no YouTube source.
- Rules: no secrets (the key is a fake `AIzaFAKEKEY-not-real-db-test`), no real names, no database URL with a password in the diff, no Claude mention, no workflow run.
- Round 1 earned: the build hand-over has the test results (before and after), lint, a self-check per brief point and known limits. The build brief itself is not in the repo, so I judged its "Done when" from the context pack and the hand-over's self-check, which has one check per edge case.

## Tests run (this session, branch as it is)

No Docker daemon in this cloud machine, so `bin/run.sh` could not run. Instead, on this machine's own Postgres 16.16 + PostGIS 3.7 + pgvector, in a throwaway cluster on port 5435 and database `pdytblf_rev1`, with a small stand-in for the Supabase `auth`, `realtime` and `vault` schemas (after `packages/ranking/scripts/db-create.sh`), I applied **all 66 migrations on the branch** (wider than the builder's main + pdytb set). Python 3.13 venv with `requirements-dev.txt` (the image uses 3.12).

- `DATABASE_URL=... python -m pytest -q -p no:cacheprovider tests/test_youtube_db.py -rs`, run 1: `14 passed in 1.54s`, no skips.
- Same command, same database, run 2: `14 passed in 1.26s`. Afterwards: 0 places, 0 events, 0 counts, 0 ledger rows, no YouTube source row. Nothing leaks.
- `ruff check --no-cache tonightly_ingest tests` (ruff 0.17.6): `All checks passed!`
- Base commit `08641257`, same database: `1 failed, 13 passed` with `psycopg.errors.ObjectInUse: cannot ALTER TABLE "places" because it has pending trigger events`, the failure the build fixes. It then left the YouTube source committed as unpaused, plus 3 places, 2 counts and 80 ledger rows (finding 2).
- The throwaway database and cluster were dropped afterwards. Full suite not run (as the brief says).
