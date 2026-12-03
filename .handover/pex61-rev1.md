# pex61 review, round 1: hand-over

Status: finished
Model: opus, effort high

Report: `.review/pex61-r1.md`. Findings 3: blockers 0, majors 1, minors 1, lows 1. Verdict: fix needed.

- Major: a venue written one way in the list and another in the hub (for example "Alchemist" and "Alchemist Bar")
  makes a correct hub item count as wrong, and `check = ok` cannot clear it; with a longer hub title the event is
  missed outright.
- Minor: events that went live before the listed announcement time are left out of hours, which pushes the median up.
- Low: the module name `coverage` is the same as the common Python coverage package.

Earned check passed: definition of done with a test per edge case, count lines pasted, self-check present.

What ran (on a8fd4181, through the heavy gate):
- `python3 -m unittest discover -s ops/tools/tests -p test_coverage.py`: "Ran 30 tests" / "OK"
- `python3 -m unittest discover -s ops/tools/tests`: "Ran 83 tests" / "OK (skipped=6)"
- `python3 ops/tools/opscheck.py validate`: "OK: 8 data files checked, 0 problem(s)"
- Not run: pnpm install and typecheck; the diff changes no workspace package.
- Probes with made-up rows in a scratch script outside the repo.

## Founder said

nothing
