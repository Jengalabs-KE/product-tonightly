Round: last check after the last fix
Findings: 5
Blockers: 0
Majors: 1
Minors: 4
Tests: fail

Reviewed: `claude/pt3a-last-test-fixes-r9qed5` at ede730cde, merged locally with `main` at 90af6932a (merge not pushed). `main` moved to 936f6ee3e during the check; the merge with it is also clean, and the parts named below were run again there with the same result. This session did not write the code.

In short: the major of round 2 is closed and the fix broke nothing. But one more test file that is green on `main` goes red with this work: 13 API tests on guest deletion. It is a small change to one test file. The backup, restore and deletion scripts themselves pass everything.

## Is the major of round 2 closed? Yes

| What round 2 asked | What I saw |
| --- | --- |
| `test_staging_runbook.py`: 11 failed | 13 passed |
| `test-staging.sh`: 2 FAIL | 0 FAIL, 165 ok, exit 0 |
| The load must not run if the guard, the backup or its check fails | Tested again. I cut each of the three links in step D in a copy: 4, 5 and 6 tests fail |
| The undo text names `restore.md` and holds no `pg_restore` | Tested. A `pg_restore` block put back in a copy: 1 test fails |
| The old restore stays refused | `main`'s old `deploy.sh` put back in a copy: 5 FAIL |

The builder's known limit was that step D ran only with stand-ins. I ran the real block on a throwaway database named `tonightly_staging`, with only the map load replaced: the backup was made, checked, and the load came next. With no key it stopped before the load. The undo (`restore.sh --from <that backup> --photos skip`) filled a new database: 274 tables with equal counts, the same rights.

## Findings

1. [major] apps/api/test/guests/my-data.test.ts:144, :192, :205, :222, :337, :482 **Landing this turns 13 API tests red.** After a guest deletes their data, this file searches every table for the guest's ID and expects to find nothing. This work adds `private.guest_deletion_list`, which keeps that ID on purpose for 45 days.
   - Input: the file on `main` alone: 29 passed. On the merged tree: 13 failed, 16 passed.
   - The new table is the only cause: with it left out of the search, in a local copy, all 29 pass.
   - It comes from the first fix (the guests' list), not from the last one. The test file was not on `oracle/pt3a` when that was written. Round 2 ran only the database's own tests for guest deletion, not the API's.
   - The code does what it should. The table holds three IDs and a date, no name and no words. Only the test is behind.
   - Smallest fix: in the test, expect `private.guest_deletion_list` for the guest's ID, and nothing at all for the name, words and token. Do not take the table out of the search for all words: then nobody would notice if a name ever got into it.

2. [minor] infra/monitoring/deletion-list.sh:229, docs/runbooks/restore.md **Still open from round 2 (finding 2).** A guest who joined again after a link reset and then deleted their data can come back after a restore, and nothing says so. These lines have not changed since; read, not run again.

3. [minor] docs/legal/19-tester-privacy-check.md:12, :78, :79, :247, docs/runbooks/takedown-drill.md (section "Backups and restore", "never pruned") **Still open from round 2 (finding 3).** These pages state the old backup rules, and line 247 names the restore that is now refused. Line 12 is one more place than round 2 listed.

4. [minor] apps/web/app/(guest)/_components/guest/MyData.tsx, `stays()` **The page tells a guest what stays after they delete, and the new list is not on it.** It names backups, but not that a random ID and a date are kept for 45 days so that a restore deletes them again. Smallest fix: one more line there. The wording is Nilay's.

5. [minor] infra/monitoring/crontab.example, the nightly backup comment **It says the job "prunes only that folder".** It also removes `deploy.sh` dumps older than 7 days from the folder above. The README and the script say it right. Smallest fix: correct the comment.

Round 1's minors 5 to 12 were not in any fix and are still open. As in round 2, they are not counted above.

## Already on `main`, not from this work

- `pnpm --filter @tonightly/tests typecheck`: 5 errors in `services/agents/src/live/config.ts` and `services/agents/src/model/config.ts`. The same 5 on `main` alone.
- `ruff` in `services/ingest`: 1 error, a line too long at `tests/test_wikiviews_db.py:193`. The same on `main` alone.
- `scripts/db-start.sh` stopped here with Docker 29.10.1: it took a missing network for an existing one and tried to remove it. I made the network by hand. Seen once, on this machine only.

## Tests run, on the merged tree

| What | Result |
| --- | --- |
| `infra/monitoring/test-backup.sh` (real database) | `Result: 100 passed, 0 failed`, nothing skipped |
| `infra/monitoring/test.sh` | `Result: 91 passed, 0 failed` |
| `infra/staging/test-staging.sh` | exit 0, 165 ok, 0 FAIL |
| `infra/jobs/test.sh` | `117 passed, 0 failed` |
| `services/ingest`, all, with a database | `1127 passed in 28.25s` |
| `supabase/tests`, all 69 files | 5,566 ok, 0 not ok, 0 errors (`pt3a_deletion_list_test.sql`: 23 of 23) |
| `apps/api`, all, in three parts | 564 passed; **13 failed**, 548 passed; 635 passed (10 more are expected failures) |
| Type checks, every package | 20 packages pass; `tests` fails as on `main`. This work changes no TypeScript |

Again on `main` at 936f6ee3e: `test_staging_runbook.py` 13 passed; `test-staging.sh` 0 FAIL; `apps/api/test/guests` the same 13 failed, 133 passed. The `supabase/` folder is the same on both, so the database tests were not repeated.

The database was a throwaway local Supabase one, built from every migration. The server's own database was not needed. Not run: photos against a real Supabase Storage (the test uses a stand-in), a real `deploy.sh` deploy, the restore runbook on staging, the other packages' own test suites.

## For landing

- The merge has no conflicts, with either `main`.
- Fix finding 1 first, then run `apps/api/test/guests/my-data.test.ts` with a database.
- The migration `20261224005000` is still the last one, so its number is fine.
- On the server, in this order, by a person: make the backup key and keep a copy off the server (`docs/runbooks/restore.md`, "The key"); deploy, which adds the new tables; run `deletion-list.sh sync --apply`; run one `nightly-backup.sh --apply`; then put in the new cron lines.
  - Until that is done the health check shows `backup` and `deletions` as FAIL, and step D for the map data stops at the backup. That is by design.
  - If staging rows name photos, the backup refuses to run until the photo store settings are filled in.

Verdict: fix needed (one test file)
