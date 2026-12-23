# pf35f-c2: check of the first fix to the lock line

Status: finished

Model: as named in the brief. Effort: high, as named in the brief.

## Result

Blockers 0, majors 2, minors 6. Tests: pass. The report is `.review/pf35f-c2.md`.

- **The major from round 1 is closed.** The timer's lock no longer says Wanjiru confirmed. Shown in the API and in a browser; the phone's result screen shows the line as it is given.
- **Two other lock lines are untrue.** Both were on `main` before this branch:
  1. The page friends open from the link says "Wanjiru locked the plan." when the timer locked it.
  2. "Nobody voted" when everybody voted, on a place that someone's limit then ruled out.

## What changed

Two files: the report and this hand-over. No code. The merges were local and are not pushed.

## Tests run

On the merge of the fix with `origin/main` at `8ff0ca1cf`:

```
API, three groups
      Tests  37 passed (37)
      Tests  116 passed (116)
      Tests  34 passed | 10 expected fail (44)
Web
      Tests  854 passed (854)
Phone
      Tests  158 passed | 2 skipped (160)
Journey, as committed (sign-up helper broken on main)
  9 failed
  1 passed (2.1m)
Journey, with the one-line helper edit, not committed
  16 passed (1.3m)
```

Again on the merge with `0b845c70b`: API `15 passed (15)`, web `4 passed (4)`, phone `28 passed (28)`.

Type checks: clean for api, web and mobile on both merges. `tests` is clean on the first merge. On the second it fails with 5 errors, as `main` does alone since `55b1cafbd`. Lint on the changed files: clean.

## Done when

- **Is the major closed:** yes.
- **Is any lock line now untrue on web or phone:** yes, findings 1 and 2 (majors), and 4, 7 and 8 (minors).
- **Diff tests and type checks run:** yes, counts above.
- **Report only, with counts and "Tests: pass/fail" at the top:** yes.

## Known limits

- The full suite was not run, and no real phone was used.
- The two small fixes in the report were tried locally and taken out again. They are not on any branch.

## What is left

- Fix findings 1 and 2, with a test for each, then check once more. The branch can land first if you prefer: it makes nothing worse, and both faults are already on `main`.
- On `main`, for another session: the journey's sign-up helper, and the `tests` type check.
- For Nilay, still open: should a full tie ask the organiser before it locks (`.handover/pf35f.md`)?
