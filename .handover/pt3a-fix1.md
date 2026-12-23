# pt3a-fix1: the four majors of review round 1

Status: finished
Model and effort I ran as: Opus 5.6, medium

What I did: guests who delete their own data are now on the deletion list, and a restore deletes them again. A restore also puts back and compares the source's rights.
The nightly backup, the deletion list and the deploy dump are each judged on their own, so a new dump hides nothing.
`deploy.sh` can no longer restore over the live database, and its plain dumps are owner-only and gone after 7 days.

Files changed:
- `supabase/migrations/20261224005000_pt3a_01_deletion_list.sql` (was `20261223230000_pt3a_01_deletion_list.sql`)
- `supabase/tests/pt3a_deletion_list_test.sql`
- `infra/monitoring/`: `backup-lib.sh`, `backup-drill.sh`, `deletion-list.sh`, `drill-scratch.sql`, `healthcheck.sh`, `nightly-backup.sh`, `restore.sh`, `monitoring.env.example`, `README.md`, `test.sh`, `test-backup.sh`, and `fixtures/{healthy,broken}/{deletions.age_minutes,deploy-dump.age_hours}`
- `docs/runbooks/restore.md`, `docs/ops/STAGING.md`, `infra/staging/deploy.sh`
- `.handover/pt3a-fix1.md`

Wiring files touched: `supabase/migrations/20261224005000_pt3a_01_deletion_list.sql`, `infra/staging/deploy.sh`

## Tests run and result

"Merge" is a throwaway merge with `origin/main` at `ce05c6e89`, never pushed and now removed.

| Command | Where | Result |
|---|---|---|
| `bash infra/monitoring/test-backup.sh` | branch | pass: `Result: 91 passed, 0 failed, 1 group(s) of cases SKIPPED (read the SKIP lines: not tested here)` |
| the same | merge | pass: `Result: 100 passed, 0 failed` |
| `bash infra/monitoring/test.sh` | branch | pass: `Result: 62 passed, 0 failed` |
| the same | merge | pass: `Result: 79 passed, 0 failed` |
| `test.sh` in a throwaway `postgres:16` container, which runs its part 2 (this server has no Postgres programs, so part 2 does not run above) | branch | pass: `Result: 74 passed, 0 failed` |
| the same | merge | pass: `Result: 91 passed, 0 failed` |
| pgTAP: `pt3a_deletion_list_test.sql`, `006`, `012` | branch | pass: `Files=3, Tests=142`, `Result: PASS` |
| pgTAP: those, plus `001`, `pf37a_account_deletion`, `pfgdel_guest_deletion` | merge | pass: `Files=6, Tests=2083`, `Result: PASS` |
| `bash -n` on every script in `infra/monitoring/` and on `deploy.sh` | branch | pass |
| `bash infra/staging/test-staging.sh` (not in the brief) | branch | **2 checks fail**, see "Known limits" |

**The new tests fail without the fix.** The new `test-backup.sh` against the old scripts, on a tree with `main` in it: `Result: 72 passed, 27 failed`. The failures cover all four majors. One of the 27, "drill --from-latest took another file", was a check with a mistake in it, which I then corrected; I did not run the corrected line against the old code. The case before it, "drill --from-latest", failed there for the right reason: the old drill took the newer, broken dump. The 45-day guest case was added after that run, so it has not been run against the old code either.

The branch runs of `test.sh` (62) and pgTAP were made before my last test-only commits. Those change `test-backup.sh` and one expected table count in part 2 of `test.sh`, which only the container runs reach. Both container runs and both `test-backup.sh` runs are after the change they depend on.

## Self-check against the brief

- **Guests:** on the merge, a guest who deleted data after the backup ("deleted" and "name stays") stays gone after a restore, and a guest the organiser released or removed is not wiped. On this branch alone those cases print SKIP and the Result line counts them, because `private.delete_guest` is only on `main`. There the test checks instead that a listed guest stops the restore.
- **Rights:** the restored database closes a new function to `anon`, lets `tonightly_discovery` use `extensions`, and has the realtime policy. A missing right fails the restore and leaves no database.
- **Health check:** beside a newer `.dump` it says FAIL for a cut, missing or old nightly backup and for a missing or stale list. `--from-latest` takes the encrypted backup.
- **`deploy.sh`:** `--restore-db` is refused with and without `--apply`, and names `restore.sh`. A test checks that no script or page of mine offers it. Old dumps go, and none is readable by others.
- **Merge:** checked against `origin/main` at `ff1ab6e55`: the only conflict is `infra/monitoring/README.md`.

## Each major (1 to 4)

1. Fixed. `test-backup.sh`, "Guests with only a plan link" (merge), and `pt3a_deletion_list_test.sql`.
2. Fixed. `test-backup.sh`, "The restored database has the source's rights".
3. Fixed. `test-backup.sh`, the health check and `--from-latest` cases beside a newer dump.
4. Fixed. `test-backup.sh`, "deploy.sh: no restore over live data, and no plain dump left lying about".

## Known limits

- **`infra/staging/test-staging.sh` now has two red checks:** "restore limited to app schemas" and "restore failure does not stop the restart". They look for the `pg_restore --clean` lines that major 4 removes. The file is outside my list, so I left it. Its owner should remove those two checks.
- Three pages outside my list still describe the old rules: `docs/runbooks/takedown-drill.md` line 90 (dumps "never pruned"), `docs/runbooks/full-disk.md` line 28, and on `main` `docs/legal/19-tester-privacy-check.md` (rows 27 and 28, line 247 and row 4 of its last table).
- The guest list holds a third ID besides guest and plan: a hash made from the join token. It tells apart two people who used the same organiser-added name, so a replay never wipes the wrong one.
- Guests who deleted their data before this migration is applied are not on the list.
- After a replay a freed seat is not given to the next in line. The API does that, not the database.
- Old unencrypted `nightly/*.dump` files are still deleted by hand (README, step e). `deploy.sh` dumps age out only at a deploy or after a good nightly backup.

## What is left or risky

- Merge: in `infra/monitoring/README.md` keep `main`'s `standin-receiver.py` row, then this branch's rows.
- The migration renames `private.delete_guest` to `delete_guest_data` and puts a wrapper in its place. A later migration must replace `delete_guest_data`, not `delete_guest`. The pgTAP file goes red if the note is lost.
- A later migration that sets a right outside our own schemas makes a restore stop until `restore.sh` has a line for it. The weekly drill shows it first.

## Founder said

nothing
