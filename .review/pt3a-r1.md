# Review: pt3a, round 1

Round: 1
Findings: 12
Blockers: 0
Majors: 4
Reviewed: `oracle/pt3a` at d430e249c, alone and combined with `main` at 55b1cafbd in a throwaway clone.
Reviewer: opus (claude-opus-5-6), effort high. This session did not write the code.

## Was round 1 earned?

Yes. The goal has a "Done when" with a test per case, the builder pasted the test results, and a self-check with known limits is there.

## Findings

1. [major] docs/runbooks/restore.md:84, supabase/migrations/20261223230000_pt3a_01_deletion_list.sql:12 **A guest who deleted their data comes back after a restore, and nobody can tell who.** `main` now lets a guest with only a plan link delete their data at once (`private.delete_guest`, pfgdel). The list only knows accounts. Tried on the combined tree: backup, guest deletes, restore. The guest's name, vote and allergies were back. Nothing records the deletion: 0 audit rows, 0 list entries. So the runbook's "Guests ... erased by hand ...: erase them again" cannot be followed. This is the likelier case in practice: a guest goes at once, while an account waits about 12 days and is usually already marked in the backup. Suggested fix: note the guest's ID (and the plan's) on the list when `delete_guest` returns 'deleted' or 'name_stays', replay it with `private.delete_guest`, and correct the runbook line.

2. [major] infra/monitoring/backup-lib.sh:148, infra/monitoring/restore.sh:141 **The restored database is not equal to the source in its rights, and the runbook puts it in use.** Row counts match, so nothing warns. I compared the full structure of source and restored. Missing after a restore:
   - `alter default privileges for role postgres revoke execute on functions from public` (b08_01). A function made by a later migration can then be run by `anon`: false on the source, true on the restored database. The runbook's next step, `deploy.sh deploy`, applies such migrations.
   - `grant usage on schema extensions to tonightly_discovery` (b26_01). As that role, a PostGIS call works on the source and gives `permission denied for schema extensions` on the restored one, so the events writer stops working.
   - The policy `plan_topic_members_listen` on `realtime.messages` (b09_01). No effect on staging today, which polls.
   `deploy.sh` never puts them back, because those migrations are recorded as applied. Suggested fix: put these three back in `restore.sh` after post-data, and compare default privileges, schema rights and policies with the source's, saved in the backup, as the counts are.

3. [major] infra/monitoring/healthcheck.sh:126, infra/monitoring/backup-drill.sh:118 **Any newer `deploy.sh` dump hides a broken nightly backup and a stale deletion list.** Both scripts take the newest file of either kind, and the list's age is looked at only when that file is an encrypted backup. Tried: with a cut nightly backup and a list 5 hours old the check says FAIL. After one newer `.dump` it says `OK backup newest dump is 1h old`. It still says OK with no encrypted backup and no list at all. `backup-drill.sh --from-latest` picks the `.dump` too. `deploy.sh` writes one at every deploy, so with a deploy every two days a nightly backup that never works (no key, photo store down) stays green. A failed weekly `verify-backup.sh --all` only reaches a log file. This breaks "caught before it is needed" and what the runbook says at line 151. Suggested fix: judge the nightly backup and the list on their own, whatever `.dump` files exist, and let `--from-latest` prefer the encrypted backup.

4. [major] infra/staging/deploy.sh:161 and :220-233 (on `main`; outside this part's files, stated by the builder) **The old way round the rules is still the one the tools recommend.** When a migration fails, `deploy.sh` itself prints "Roll back with: deploy.sh rollback --restore-db --apply", and `docs/ops/STAGING.md` says the same. That restores over the live database with no deletion list. The same script keeps 7 unencrypted dumps with no age limit, so a deleted person stays in plain files. The new runbook says truly not to use it, but someone following the error message will not see that. Read, not run. Suggested fix: make `--restore-db` refuse and point to `restore.sh`, change the two texts, and encrypt or age out the dumps. The orchestrator must decide who does this, since the builder was not allowed to touch the file.

5. [minor] infra/monitoring/restore.sh:64 **A failed restore into a database that already existed and was empty leaves it filled, with deleted people in it, and does not say so.** Only a database the script created is dropped. Tried: the mass-deletion guard stopped the run and 12 accounts stayed, one of them deleted after the backup. A second run is refused. The runbook (line 54) says nothing half-restored is left. Suggested fix: print a warning to drop it, and correct the runbook.

6. [minor] infra/monitoring/deletion-list.sh:106 **`forget` also loses a waiting request.** Tried: a person asks to be deleted after the backup, the bug removes them, `forget` runs, the restore follows. They are back as a normal account with no deletion date and no request. `forget` says real deletions "must now be deleted again by hand" but does not say whose. Suggested fix: keep the due date when 'deleted' replaces 'requested', put such entries back to 'requested', and print the IDs taken off.

7. [minor] infra/monitoring/restore.sh:163 **The mass-deletion guard is silent at the size it is for.** It needs more than 5 accounts and more than a quarter. Tried: a bug removed 4 of 11 accounts and the restore deleted them again with no question (5 in all, with one real deletion). With 20 testers a bug can take 5 unseen. Suggested fix: always print the number, and ask from 3 accounts or 10%.

8. [minor] infra/monitoring/restore.sh:85 **An old list is accepted with one line of text when the running database cannot be read.** The list only has to be newer than the backup. If the 5-minute copy stopped hours before the database was lost, those deletions are missed, and finding 3 can hide that it stopped. Read, not run. Suggested fix: stop when the list is over an hour old and the database cannot be read, unless a flag says go on.

9. [minor] infra/monitoring/restore.sh:94 **"Empty" does not cover everything.** Tried: a database with a large object and a table with a row in schema `extensions` was accepted. Nothing was overwritten. Other rows in `auth` and `realtime` are not looked at either. Suggested fix: add large objects, and tables in `extensions` that no extension owns.

10. [minor] supabase/migrations/20261223230000_pt3a_01_deletion_list.sql:42 **A deleted tester's invite code can come back.** On `main` the code row (label, hashed phone number) goes with the account. Tried: the code was made before the backup, then used, then the account was deleted. After the restore the code row was there again and not cancelled. Narrow: it needs a deletion soon after joining. Suggested fix: a runbook line to check codes after a restore, or cancel unused ones.

11. [minor] docs/runbooks/restore.md:119 **The runbook does not say that backups and key are on one server,** so losing the server loses every backup, even with Nilay's copy of the key. The builder says it in the hand-over only. Suggested fix: one line in "The key".

12. [low] infra/monitoring/deletion-list.sh:199 **Tidiness.** An account whose request was overdue is deleted by the replay, but its list entry is written back as 'requested'. Deleted people's IDs are on a command line at restore.sh:160. An encrypted backup that fails its checksum is reported as "pg_restore could not read it all". Read, not run (the last one was seen).

## What holds

- Deleted accounts: rows naming the deleted person are in the same tables, with the same counts, in the source after deletion and in the restored database. This was on the combined tree, with pf37a in, over every table of our schemas and `auth`.
- Cut, changed, unsigned and wrong-key backups are refused. A cut or missing list is refused. A cut list is never overwritten.
- Counts: every table of the six backed-up schemas is counted in the dump's own snapshot. I found no way for a mismatch to pass.
- Encryption: files are owner-only, the work folder is removed, and the key and the database secret are on no command line. Backups and `monitoring.env` are git-ignored.
- The 45-day list life covers the backup age limit: a backup 45 days old is refused, also when it is the newest.
- The number 20261223230000 is still after `main`'s latest (20261223210000).
- Merge: only `infra/monitoring/README.md` conflicts, as the builder says. `healthcheck.sh` and `test.sh` merge by themselves and pass.
- The runbook's two rename commands work (own databases, nothing connected).

## Tests run

On the branch as it is:

- `bash infra/monitoring/test-backup.sh`: `Result: 63 passed, 0 failed` (the database container was there; not skipped)
- `bash infra/monitoring/test.sh`: `Result: 59 passed, 0 failed` (part 2 needs Postgres server programs this server does not have, so it did not run; part 3 did)
- pgTAP pt3a, 006, 012: `Files=3, Tests=128, Result: PASS`

On the combined tree:

- `test-backup.sh`: `Result: 63 passed, 0 failed`
- `test.sh`: `Result: 76 passed, 0 failed` (part 2 not run, same reason)
- pgTAP pt3a, 001, pf37a, pfgdel: `Files=4, Tests=1942, Result: PASS`

Not run: photos against a real Supabase Storage (only the made-up store), `deploy.sh`, and the runbook on staging. All my databases are dropped.

Tests: pass
Verdict: fix needed
