# pf17c-rev1: review of the Plansy source job failure alert, round 1

Status: finished
Run: pf17c-rev1-a1
Model: Opus 5.6 (`claude-opus-5-6`), effort high
Branch: oracle/pf17c-rev1-a1 (commit only, nothing pushed)

## Founder said

Nothing typed in this session.

## Result

Verdict: **fix needed**. 6 findings: 0 blockers, 2 majors, 3 minor, 1 low. The report is `.review/pf17c-r1.md`.

The task itself works: one broken job gives one alert, and the next good run says recovered. The two majors are in the
health check, which this part also changed. Both are alerts the old code sent and the new code does not:

1. While a job is failing, a second outage of something else (for example the API) within an hour is not sent.
2. An old "failing" mark silences the health check for that job for good, if the runner no longer runs.

Both have a small fix in the report. I tried them on a scratch copy outside the repository, and both cases were then sent.
I did not run the full test suites on that copy.

## Tests

- `infra/jobs/test.sh` 116 passed; `infra/monitoring/test.sh` 63 passed; `test-systemd.sh` 57 passed; discovery pytest 258 passed, 19 skipped.
- The new tests fail on the old code, as they should (10, 3 and 2 failures).
- The branch merges cleanly with `origin/main`.

## Left

- A fix round for findings 1 and 2, with a test for each. Findings 3 to 6 can go with it or be accepted.
- No code was changed, no database was made, and nothing was left running.
