Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), high
What I did: Reproduced the ObjectInUse failure on a fresh database (main b86e9f51 migrations + the pdytb migration) and fixed the set-up of the delete-blocked test with `set constraints all immediate` before the first `alter table`.
Also found that the first full run leaked committed rows (the product's `cmd_run` commits on the test connection), so a second run failed two earlier tests. Tests now build the database object through `make_db`, whose `commit` does nothing, so everything rolls back.
The local Supabase container `supabase_db_tonightly` was already running; I used it as it was and only made and dropped my own database `tonightly_pdytblf`.
Files changed: services/ingest/tests/test_youtube_db.py (test set-up only; no assertion changed, no product code, no migration); .handover/pdytblf-build.md
Wiring files touched: none
Tests run and result:
- Before any change, fresh database: `heavy -- env INGEST_DATABASE_URL=...tonightly_pdytblf bash services/ingest/bin/run.sh --pytest tests/test_youtube_db.py -rs`: FAIL, `1 failed, 13 passed in 2.71s` (`test_delete_blocked_removes_counts_of_removed_held_and_opted_out_items`: `psycopg.errors.ObjectInUse: cannot ALTER TABLE "places" because it has pending trigger events`, at the `alter table public.places disable trigger user` line).
- After only the `set constraints all immediate` fix, run on that same (now dirty) database: `2 failed, 12 passed` (the paused-source test and `test_paused_source_no_request_no_row` saw rows committed by the first run). That is what led to the `make_db` change.
- After both changes, rebuilt database: same command: pass, `14 passed in 2.44s`, no skips. Run again on the same database: `14 passed in 1.99s` (nothing leaks).
- `heavy -- bash services/ingest/bin/run.sh --lint`: pass, `All checks passed!`
- Database `tonightly_pdytblf` dropped afterwards.
Self-check against the brief:
- test_youtube_db.py passes on b86e9f51 migrations + pdytb migration: yes, 14 passed, 0 skipped (`-rs` shows none).
- Delete-blocked test still stores the rows before the blocks and `delete_blocked()` returns 3: yes, the `assert ydb.delete_blocked() == 3` and all other assertions are untouched; the rows are still stored before the `alter`/block steps.
- No assertion weakened, no product or migration file changed: `git diff --stat 08641257` lists only services/ingest/tests/test_youtube_db.py and the hand-over.
- Source still ships paused: `test_source_is_created_paused_as_a_feed_and_never_unpaused` passes (it only had its `YoutubeDb(db_conn)` swapped for `make_db(db_conn)`).
- Hand-over says `Status: finished` and is committed: yes.
Known limits:
- I ran only the YouTube test file (as the brief says), not the Commons test file (not on this branch) or any other test.
- The `make_db` helper replaces `commit` on the object only; tests never exercise the real `commit`. The `commit` calls in `cmd_run` are still covered by the test run, as no-ops.
- Not run against the repo's full migration set on this branch, only main b86e9f51 plus the one pdytb migration, as the brief says.
What is left or risky: nothing. The test's own docstring says "everything is rolled back"; that is now true.

## Founder said
nothing
