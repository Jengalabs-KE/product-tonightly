# Review: pdytblf, round 1

Reviewer: fresh cloud session, opus (claude-opus-5-5), effort high. Did not write this code.
Diff reviewed: `0864125713c742aa523275260dca800d5953ff5f..oracle/pdytblf` (`e918a429`).
Status of this report: draft, tests not yet tried.

Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] services/ingest/tests/test_youtube_db.py:39 `make_db` turns `commit` into a no-op, so no database test now reaches a real `COMMIT`; in `cmd_run`'s paused-mid-run path, `save()`'s `rollback` now undoes the whole test (set-up included) instead of only the work after the ledger commit, so "the call ledger survives a stopped save" is not checked on a real database. Commit order is still checked with the fake database (`tests/test_youtube.py:461-483`) and `YoutubeDb.commit` is one line, so the limit is acceptable; the hand-over's "the commit calls in cmd_run are still covered, as no-ops" overstates it. Suggested fix (later, not this round): note the limit in the test docstring, or a test that turns `commit` into a `SAVEPOINT`/`RELEASE` pair so the ledger-survives path is checked without leaking.
2. [low] services/ingest/tests/test_youtube_db.py:1-2 the module docstring still says "Owed to the server gate: not run in the build session" (now run and passing), and names `DATABASE_URL` while the run instruction uses `INGEST_DATABASE_URL` (run.sh maps one to the other). Suggested fix: drop the "owed" sentence; say the run sets `INGEST_DATABASE_URL`.
Tests: (pending)
Verdict: minors only (pending tests)
