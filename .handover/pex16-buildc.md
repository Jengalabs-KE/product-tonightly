Status: started
Model and effort I ran as: fable, high

In progress, not finished and not blocked (3 Dec 2026, 18:01 Nairobi time). This is a progress push, asked for by
the kit check below. The final hand-over replaces this file.

What is done so far:
- Step 0: early push.
- Step 1: every Need is there (branch `oracle/pex16` at 761daea, the six source files, `tests/test_cheap.py`, `uv`).
  Base run in `services/discovery`: `291 passed, 81 skipped`.
- Step 2: read `extract.py`, `schedule.py`, `budget.py`, `config.py`, `cli.py` and the model tests.
- Step 3, first half: the tests are written first (`services/discovery/tests/test_extract_local.py`) with 20 made-up
  pages and their recorded readings under `services/discovery/tests/fixtures/local_reader/`. They fail now, as
  they should: the code is not built yet (`ImportError: cannot import name 'LOCAL_BATCH_PREFIX'`).

What comes next: build items 1 to 6 of the brief, run the full tests, self-check, final hand-over.

Until the final hand-over, `uv run pytest` on this branch is red (the new test file cannot be imported).

## Founder said
- 3 Dec 2026, about 18:00 Nairobi time (15:00 UTC), typed in this session: "Kit check: no new commit on your branch
  for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a
  Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the work so far at once (the fixtures, the tests and this
  note). I did not write `finished` or `blocked`, because neither is true yet: the part is half built and nothing
  blocks it. I go on and push the final hand-over with the true status.
