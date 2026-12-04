# Hand-over: plmin4 rev1 (review, round 1)

Status: finished
Model: Opus 5.5, effort high

## Outcome

Report: `.review/plmin4-r1.md`. Reviewed `oracle/plmin4` at `5d094e47ebb66e12227df81b8310cbf399a08430` against `main` `b3db25e2`.
Findings 8: blockers 0, majors 2, minors 3, lows 3. Tests: pass. Verdict: fix needed.

- Major 1: the new per-page no-answer limit (5) also counts a server that is down. 2.5 hours of server outage fails all of the night's pages for up to 14 days (`main`: all read when the server returns). Checked with a probe.
- Major 2: the builder did not run lint on the changed files (round-1 gate). My own ruff run shows only style items.
- Minors: Instagram "unsure" accounts never move down the list, so 3 of them stop every run; the Facebook flag is keyed by venue id/name/position, not page id, so a corrected page id stays flagged; a killed page loses its no-answer count.
- Fix-brief findings 1, 10 and the http part of 11 were left by the builder; I agree each needs a file outside the list or Nilay's decision.

## What ran

- `uv run --directory services/discovery pytest tests/test_cli.py tests/test_social_fbtt.py tests/test_social_ig.py` on the tip: 77 passed.
- The same files with `main`'s four source files: all 23 new test cases fail, so each fix has a test that fails without it.
- Four scratch probes (not committed) confirmed findings 1, 3, 4 and 5; the finding-1 probe passes on `main`.
- `uvx ruff check` on the seven changed files: style items only.
- Not run: test_extract_local.py, test_social_fix1.py, test_b26lite.py (not changed; the brief limits the run to the changed test files).

All the work ran in a separate scratch worktree. This branch holds only the report and this hand-over.

## Founder said

(nothing in this session)
