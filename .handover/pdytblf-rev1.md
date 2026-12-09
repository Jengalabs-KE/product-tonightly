# Hand-over: pdytblf rev1 (review round 1)

Status: finished
Model and effort: opus (claude-opus-5-5), effort high
Session kind: cloud review, fresh session (did not write the code)
Branch: claude/pdytblf-rev1-a1-751wso
Report: `.review/pdytblf-r1.md`

## Founder said

nothing

## Result

Round 1: 3 findings, 0 blockers, 0 majors (2 minor, 1 low). Tests: pass. Verdict: minors only.
Assertions weakened: no.

- The change is test set-up only (two files) and does what the goal says. `set constraints all immediate`
  makes the delete-blocked test stricter, not looser. `make_db` stops the tests from committing.
- Minor 1: no database test now reaches a real `COMMIT`; acceptable, as commit order is checked with the fake database.
- Minor 2 (follow-up for Nilay, outside the diff): the old test file commits the YouTube source as **unpaused**
  in whatever database it ran against (run.sh's default is the shared `postgres` database). I reproduced it on
  the base commit. Any database the old test touched should be checked and re-paused. No request is made meanwhile,
  because the shipped verdict still blocks calls.
- Low 3: the test docstring still says "owed to the server gate".

## Tests run

No Docker daemon on the cloud machine, so `bin/run.sh` could not run. I used this machine's own Postgres 16.16
with PostGIS and pgvector (installed from the PostgreSQL apt repository), in my own throwaway cluster on port 5435,
with a small stand-in for Supabase's auth, realtime and vault schemas, and applied all 66 migrations on the branch.

- `pytest -q tests/test_youtube_db.py -rs`: run 1 `14 passed in 1.54s`; run 2 on the same database `14 passed in 1.26s`;
  nothing left behind.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Base commit `08641257`: `1 failed, 13 passed` (the `ObjectInUse` failure), and it leaked rows (finding 2).
- The throwaway database and cluster were dropped afterwards. The machine's existing Postgres cluster was not
  stopped or restarted. Full suite not run. No CI or workflow run.
