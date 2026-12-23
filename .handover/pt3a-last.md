# pt3a-last

Status: finished
Model and effort: as the brief set them (effort medium); the model is named in the session's chat report, not in git.
Base: `oracle/pt3a`, with `main` at 01bb0f4c5 merged in.

## In short

The one major of the last check (`.review/pt3a-r2.md`, kept on this branch) is fixed. Both test files are green again on the merged tree. Only tests and the merge changed: no script, migration or runbook step was changed by this fix.

## What changed

- `services/ingest/tests/test_staging_runbook.py`: step D is now tested as the runbook has it, with stand-in scripts. The OpenStreetMap load does not run if the guard, the backup or the backup's check fails. The undo text must name `restore.md` and hold no command and no `pg_restore`. The old tests for the removed "restore over the live database" block are gone.
- `infra/staging/test-staging.sh`: the two checks for the removed restore are deleted.
- The same file had two more failures that the check did not see, because `main` got new checks after it. They ran `rollback --restore-db` and expected it to work, and expected a `compose stop` call that only that restore made. They now run a plain rollback. New checks: `rollback --restore-db` is refused with exit 2, names the runbook and never calls docker; a plain rollback never reaches the database; `deploy.sh` holds no `pg_restore`.
- Merge conflicts: `infra/monitoring/README.md`, done as the check says. `docs/ops/STAGING.md`, new since the check: `main` had only added the project name to the undo block this branch removes, so this branch's text stays.

## Tests run, on the merged tree

Before the fix:

- `test_staging_runbook.py`: `11 failed, 4 passed in 0.15s`
- `test-staging.sh`: 4 FAIL, 158 ok

After the fix:

- `test_staging_runbook.py`: `13 passed in 0.12s`; ruff: `All checks passed!`
- `test-staging.sh`: exit 0, 0 FAIL, 165 ok
- `infra/monitoring/test.sh` (beside the merge): `Result: 91 passed, 0 failed`; its part 3 needs the server's database container and did not run

The new tests were also tried against broken copies: each of the three `&&` links in step D cut (5, 6 and 4 tests failed), and `main`'s old `deploy.sh` put back (5 FAIL).

Not run: the database tests (`infra/monitoring/test-backup.sh`, pgTAP). This fix changes no database code. The last check ran them green on its merged tree. The full suite was not run, as the brief says.

## Done when

- Start from `oracle/pt3a`, merge the current `main`: yes
- The last check is on this branch: yes, `.review/pt3a-r2.md`
- Only the major is fixed, with tests that failed first: yes
- No check weakened: yes. The checks taken out tested the restore that is now refused; its refusal is tested instead
- Database tests of what changed: nothing in the database changed
- Minors listed as left: yes, below

## Known limits

- The step D tests use stand-ins. No real backup or load ran.

## Left (minors, not fixed)

1. Check 2, finding 2: a guest who joined again after a link reset and then deleted their data can come back after a restore, and nothing says so. `restore.md` is wrong on this point.
2. Check 2, finding 3: old backup rules still stand in `docs/legal/19-tester-privacy-check.md` (lines 78, 79, 247) and `docs/runbooks/takedown-drill.md` (line 116 at the time of the check).
3. Check 1, minors 5 to 12 (`.review/pt3a-r1.md`).
4. `STATUS.md` is not changed here: the merge session updates it when this lands.
