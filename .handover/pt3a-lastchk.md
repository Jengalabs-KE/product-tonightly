# pt3a-lastchk

Status: finished
Model and effort: as the brief set them (effort high); the model is named in the session's chat report, not in git.
Checked: `claude/pt3a-last-test-fixes-r9qed5` at ede730cde, merged locally with `main` at 90af6932a (not pushed)

## In short

Report: `.review/pt3a-lastchk.md`. 0 blockers, 1 major, 4 minors. Tests: fail.

The major of round 2 is closed and the last fix broke nothing. One new major: 13 API tests in `apps/api/test/guests/my-data.test.ts`, green on `main`, go red with this work. They search every table for a deleted guest's ID, and the new deletion list keeps that ID on purpose. Only the test needs a change.

## What changed

Only `.review/pt3a-lastchk.md` and this file. No code.

## Tests run, on the merged tree

- `test-backup.sh`: `Result: 100 passed, 0 failed`
- `infra/monitoring/test.sh`: `Result: 91 passed, 0 failed`
- `test-staging.sh`: exit 0, 165 ok, 0 FAIL
- `infra/jobs/test.sh`: `infra/jobs tests: 117 passed, 0 failed`
- `services/ingest`: `1127 passed in 28.25s`
- `supabase/tests`: 69 files, 5566 ok, 0 not ok, 0 errors
- `apps/api`: `Tests  564 passed | 1 expected fail (565)`, `Tests  13 failed | 548 passed | 9 expected fail (570)`, `Tests  635 passed (635)`
- `my-data.test.ts` on `main` alone: `Tests  29 passed (29)`
- Type checks: 20 packages pass; `tests` has 5 errors, the same 5 on `main` alone

## Done when

- Each major the round 2 check named is closed or not: yes, closed
- Did the fix break anything: no. The new major comes from the first fix
- All tests of each changed package, and type checks: run, results above
- Faults already on `main` named: yes, three, in the report
- The sha of `main` merged: 90af6932a. `main` moved to 936f6ee3e meanwhile; clean there too, the same 13 fail
- What landing needs: in the report, "For landing"
- Database tests on a throwaway local database: yes. The server's own database was not needed
- Report only: yes

## Known limits

- Photos ran against a stand-in, not a real Supabase Storage. No real deploy, and the restore runbook was not walked on staging.
- Findings 2 and 3 were read again, not run again.
- The test suites of packages this work does not change were not run, except `apps/api` and `infra/jobs`.

## What is left

- Fix finding 1 (one test file), then land.
- Minors 2 to 5, and round 1's minors 5 to 12.
- By a person on the server: the backup key, the first deploy, the first backup, the cron lines.
