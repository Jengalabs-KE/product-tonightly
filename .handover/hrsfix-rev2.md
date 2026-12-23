# hrsfix-rev2: hand-over

Status: finished

Run: hrsfix-rev2-a1
Model: Opus 5.6 (claude-opus-5-6), effort high
Branch: oracle/hrsfix-rev2-a1 (reviews oracle/hrsfix at c0eb21c76). Commit only, not pushed.

## Founder said

(nothing)

## Result

Report: `.review/hrsfix-r2.md`. Verdict: fix needed. 6 findings: 0 blockers, 2 majors, 2 minor, 2 low. Tests: fail (one
test on main, only after the merge).

- **Round 1's major is fixed.** All its inputs, and two new ones, are now held for a person. A true change is written.
- **Major 1:** a "closed" line about one date or one part of the venue ("Friday 25 December: closed", "Sunday kitchen
  closed") can still replace good times with Closed, and nobody is asked. The old code asked. The fix is in the page
  reader, `facts.py`.
- **Major 2:** the branch merges into main (f4032ee60) with no conflicts, but main's pf44 counting test then fails. It
  still expects plain hours to be skipped. The new numbers are in the report.

## Next step

One small fix part for both majors, on top of today's main, then a check of those two points only.

## Tests

Run on the merged tree through the heavy gate: venue crawl 119, ingest 26, web 24 and phone 23 passed. The pf44 counting
test: 5 passed, 1 failed. Not run: lint, typecheck, a screen walk.

## Clean-up

The private test database is dropped. The merged copy, the old-code copy and the probe scripts are in the run folder,
which is removed when the part ends. No code was changed.
