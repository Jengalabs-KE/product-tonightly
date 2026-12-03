# Hand-over: pex16, review round 2

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/pex16-rev2-a1-3a5dbh, from oracle/pex16 at 50d5440

What I did: reviewed the fix1 diff (9a4c532..oracle/pex16, six files) against round 1's finding 1 and the task's
goal. The report is `.review/pex16-r2.md`.

Result: round 1's major is **fixed**. With 30 pages queued, a cap of 20 and the server refusing all night, nothing
fails and all 30 are read over the next two nights. 5 new findings: 0 blockers, 0 majors, 3 minor, 2 low.
Verdict: minors only. Tests: pass.

- Minor 1: a page that always times out (server up) is sent every tick, every night, for 14 days, and it keeps the
  alert open though the server answers other pages.
- Minor 2: HTTP 408 and 429 fail the page; they mean "try later".
- Minor 3: put-back pages wait behind new pages and can expire unread when more new pages than the cap arrive.
- Low 4: the alert stays open if the reader is switched off.
- Low 5: the test with the real transport does not check `no_answer`, and its name is out of date.

Tests run: from `services/discovery`, `timeout 900 uv run pytest tests/test_extract_local.py tests/test_schedule.py`
gave 96 passed, 10 skipped (the skips are database tests). The brief's `PYTHONPATH=src python3 -m pytest` form could
not import here (`trafilatura` is not installed in the system Python), so I used `uv run` as the brief allows. My
attack tests ran from the scratchpad with the test module's helpers; they are not committed. Not run: the full
suite, the database tests, any GitHub Action.

What is left: round 2 is the last round. Its minors and lows go to OPEN-ITEMS.md.

## Founder said

Nothing.
