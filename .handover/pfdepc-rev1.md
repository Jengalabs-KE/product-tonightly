# pfdepc round 1 review: hand-over

Status: finished
Run: pfdepc-rev1-a1
Model: Opus 5.6 (claude-opus-5-6), effort high
Branch reviewed: oracle/pfdepc (514f69701)

## Result

Verdict: minors only. No blockers, no majors, one minor, one low. Report: `.review/pfdepc-r1.md`.

The fix works: `deploy.sh` names `plansy-staging` in every compose call, whatever the shell or the settings file says. The new tests fail on the old code. It merges cleanly with `origin/main` at 11a3e8cd5.

## For whoever merges

Main has since gained `docs/ops/TESTER-CODES.md`. Its line 33 is a staging compose command with no project name. Add `-p plansy-staging` there after the merge; the tests do not catch it.

## Not run

The database parts of `infra/monitoring/test.sh`. They test backups, which this change does not touch, and they build databases inside the container that also holds staging.

## Founder said
(nothing)
