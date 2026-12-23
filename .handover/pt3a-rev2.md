# Hand-over: pt3a-rev2 (review, round 2)

Status: finished
Run: pt3a-rev2-a1
Model: Opus 5.6, effort high
Branch: oracle/pt3a-rev2-a1

## Result

Report: `.review/pt3a-r2.md`. Verdict: fix needed. 3 findings: 0 blockers, 1 major, 2 minors.

- All four majors of round 1 are fixed, checked with round 1's inputs and my own.
- **The major:** the fix leaves two test files red that are green on `main`: `services/ingest/tests/test_staging_runbook.py` (11 of 15 fail) and `infra/staging/test-staging.sh` (2 checks fail). They check the old restore that was rightly removed.
- The minors: a guest who had to join again before deleting their data comes back after a restore without a word; four lines on other pages state the old rules.

## Next

1. A small fix part for finding 1. It must be allowed to touch those two test files. Findings 2 and 3 fit in the same part.
2. Merge with `main`: one conflict, `infra/monitoring/README.md`. The report says how to resolve it.
3. Round 1's minors 5 to 12 are still open.

## State

No code changed. My test databases and containers are gone. The throwaway clone is in the run folder and goes with it.

## Founder said

Nothing.
