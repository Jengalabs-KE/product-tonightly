Round: 2
Findings: 3
Blockers: 0
Majors: 1

Reviewed: `oracle/pt3a` at db1c65e97, merged with `main` at ff1ab6e55 in a throwaway clone. Reviewer: Opus 5.6, effort high. This session did not write the code.

In short: all four majors of round 1 are fixed, and backup and restore do what they promise. But the fix for major 4 breaks two test files that are green on `main`. One small fix to those tests and this can land.

## Findings

1. [major] services/ingest/tests/test_staging_runbook.py:17 and infra/staging/test-staging.sh:32-33 **Landing this turns two green test files red.** Both still check the old "restore over the live database" text that the fix rightly removed from `docs/ops/STAGING.md` and `deploy.sh`.
   - Input: `pytest tests/test_staging_runbook.py`. On `main`: 15 passed. On the merged tree: 11 failed, 4 passed. The fix's hand-over does not mention this file.
   - Input: `bash infra/staging/test-staging.sh`. On `main`: no FAIL. On the merged tree: 2 FAIL ("restore limited to app schemas", "restore failure does not stop the restart"). The hand-over does say this.
   - It matters beyond the colour: the 11 include the tests that the OpenStreetMap load never runs when the guard or the backup fails. Nothing tests that now.
   - Smallest fix: delete the two checks in `test-staging.sh`. In the Python file, point the step D tests at the new block (stub `nightly-backup.sh` and `verify-backup.sh`; the load must not run if the guard or either script fails), and replace the undo tests with one that says the undo text names `restore.md` and holds no `pg_restore`.

2. [minor] infra/monitoring/deletion-list.sh:229, docs/runbooks/restore.md:95 **A guest who had to join again before they deleted their data comes back, and nothing says so.** The list knows a guest by one join.
   - Input: backup with Zola (joined by the link) and Nia (a name the organiser added), both with a vote and an allergy. The organiser resets the link, both join again, both delete their data. Restore: exit 0, 4 guests on the list, "2 guest(s) deleted again". Zola's and Nia's names, votes and allergies are back under the old join.
   - Minor, because the reset, the new join and the deletion must all fall between the backup and the restore, and because the opposite choice (wiping somebody who never asked) is worse. The runbook is wrong here: it says such guests "did not ask to be deleted".
   - Smallest fix: when a listed guest's plan is in the restored database but the join is not, print the plan's and guest's IDs, and add a runbook line to look at those plans by hand.

3. [minor] docs/legal/19-tester-privacy-check.md:78, :79 and :247, docs/runbooks/takedown-drill.md:116 **Pages on `main` still state the old rules**: dumps with "no age limit" or "never pruned", nightly backups as plain `.dump` files, and `deploy.sh rollback --restore-db`, which is now refused. Read, not run. Smallest fix: correct these four lines.

## The four majors of round 1

| Major | Round 1's input | My own inputs | Result |
| --- | --- | --- | --- |
| 1 Guests come back | Guest deletes after the backup, restore: name, vote and allergies stay gone | (a) A renamed guest on a bill: the organiser's name is back in the list, the bill and the chat text; a light guest's suggestion is gone. (b) The restored database becomes the live one, another guest deletes, new backup, restore: gone too. The list applied twice: no change. (c) Finding 2 | Fixed, but for finding 2 |
| 2 Rights are lost | New function closed to `anon`, PostGIS for the events writer, realtime policy: same as the source | (a) The whole structure of both databases, every schema, about 31,700 lines: only brackets and one column label differ. (b) An empty database that already existed as the target: same rights. (c) An unknown policy on `storage.objects`: the restore stops and names it; a policy with a new line and a bar in its text compares equal | Fixed |
| 3 A new dump hides a broken backup | Cut backup, list 5 hours old, newer `.dump`: FAIL on both lines. No backup and no list: FAIL on both | (a) Lost checksum file, with a `.dump` in `nightly/` too: FAIL. (b) Newest backup cut, an older whole one beside it: FAIL. (c) Only a leftover `.partial`: FAIL. (d) List of 61 minutes FAIL, of 59 OK. The drill takes the encrypted backup | Fixed |
| 4 The old way round the rules | `rollback --restore-db --apply`: refused, exit 2, docker never called | (a) A failed `pg_dump` leaves no plain part behind. (b) 9 dumps and a deploy: 7 stay, none readable by others. (c) `DUMP_KEEP_DAYS=0`: refused before anything runs | Fixed; the tests were left behind (finding 1) |

Round 1's minors 5 to 12 were not in the fix and are still open (read, not run again). They are not counted above.

## Merge with today's `main`

One conflict, `infra/monitoring/README.md`, in the table of scripts. Keep `main`'s `standin-receiver.py` row, then this branch's seven rows (`backup-drill.sh` to `test-backup.sh`), and drop `main`'s `backup-drill.sh` and `nightly-backup.sh` rows. Everything else merges by itself. The migration number 20261224005000 is after `main`'s latest (20261224000100). `main` calls `private.delete_guest` in one place, and that still works through the new wrapper.

## Tests run, on the merged tree

- `infra/monitoring/test-backup.sh`: 100 passed, 0 failed. No group skipped
- `infra/monitoring/test.sh`: 79 passed, 0 failed (its part 2 did not run: this server has no Postgres programs)
- pgTAP pt3a, pfgdel, pf37a, 001: Files=4, Tests=1964, PASS
- `test_staging_runbook.py`: 11 failed, 4 passed. `test-staging.sh`: 2 FAIL

Not run: photos against a real Supabase Storage, a real `deploy.sh`, the runbook on staging. My databases and containers are gone.

Tests: fail
Verdict: fix needed
