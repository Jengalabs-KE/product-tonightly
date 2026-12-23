# pt3a-p1: a backup that restores

Status: finished

Model: Sonnet 5.6, effort high.

## Founder said

- 2026-12-23 07:13 EAT (typed in this window and signed as the orchestrator, recorded here to be safe): "Orchestrator, order 39: please start no new tests, builds or other heavy commands until I write 'go on' (about 25 minutes). Let a running one finish. Reading, writing and committing may go on; do not end your session for this and do not report untested work as finished."
  - What I changed: no test or build started after it until "go on".
- 2026-12-23 07:27 EAT (same window): "Orchestrator: the full run is over. Go on with your tests."
- 2026-12-23 08:04 EAT (same window): "Orchestrator: if this part has a database migration, number it 20261223230000 (git mv, update every mention); main is now at 20261223200000 and older numbers clash. This number is reserved for you. No migration: ignore this."
  - What I changed: the migration is now `20261223230000_pt3a_01_deletion_list.sql`.

## What changed

The backup is one encrypted, dated file: the database, a row count for every table, the database's secrets (the key that seals phone numbers) and the photo store. It is read back in full before it is kept. The newest 7 are kept, and none older than 30 days except the newest.

A restore goes only into an empty database. It compares every table's count, deletes again everyone on the deletion list, and only then puts the photos back.

The deletion list holds an ID, a state, two dates and the "keep my Takes" choice, for 45 days. It is copied out of the database every 5 minutes, encrypted. A backup 45 days old or more is refused.

- New: `infra/monitoring/` `backup-lib.sh`, `restore.sh`, `verify-backup.sh`, `deletion-list.sh`, `photos.py`, `fixtures/fake-storage.py`, `test-backup.sh`.
- Rewritten or changed: `nightly-backup.sh`, `backup-drill.sh`, `healthcheck.sh`, `test.sh`, `README.md`, `crontab.example`, `monitoring.env.example`, `docs/runbooks/restore.md`.
- Database: migration `20261223230000_pt3a_01_deletion_list.sql` and `supabase/tests/pt3a_deletion_list_test.sql`.

## "Done when", with proof

From `test-backup.sh`, made-up people, 63 passed, 0 failed:

| Done when | Proof |
| --- | --- |
| A restore gives equal counts | "every table has the same count as the source" (268 tables on this branch, 271 with today's `main`) |
| A deleted person's rows and photos stay gone | Bob: no account, sign-in row, Take or photo row; their ID in no ID column of `public` or `pseudo` (audit log aside); three photos not put back. Dave kept their Takes: the Take stays with no author, the profile photo stays gone |
| A restore over a database that holds anything is refused | Refused: the running database, a database with one empty table, one with a single sign-in row, and a photo store that holds files |
| A damaged or cut-short backup is caught before it is needed | Caught: cut to 85%, 8 changed bytes, cut with a matching checksum, missing checksum, wrong key. The 5-minute health check shows FAIL for a cut file |

## Tests

On this branch:

- `bash infra/monitoring/test-backup.sh`: `Result: 63 passed, 0 failed`
- `bash infra/monitoring/test.sh` on the server: `Result: 59 passed, 0 failed`
- `test.sh` in a throwaway postgres:16 container (parts 1 and 2): `Result: 71 passed, 0 failed` (run before the last small fixes)
- pgTAP, 6 files (pt3a, 001, 005, 006, 009, 012): `Files=6, Tests=2068 ... Result: PASS`
- API, `privacy.test.ts` and `worker.test.ts`: `Tests 28 passed (28)`
- Photo copy against a real Supabase Storage container (v1.98.8), once: 4 files out, store emptied, 2 put back, the 2 of deleted people or rows left out, bucket settings recreated.

On a throwaway copy of this branch combined with today's `main` (not merged into the branch):

- `test-backup.sh`: `Result: 63 passed, 0 failed` (main up to migration 20261223200000)
- pgTAP, 7 files (the 6 above and `pf37a_account_deletion_test.sql`): `Files=7, Tests=2119 ... Result: PASS`
- `test.sh`: `Result: 76 passed, 0 failed` (before main's last migration arrived; `infra/monitoring/test.sh` did not change with it)

Things that went wrong on the way:

- `fastsetup db create` refuses this project, so I made my own databases with `apps/api/scripts/test-db.sh`. All are dropped.
- My first API run set only `TEST_DB_NAME`. The tests then used the shared `tonightly_api_test`, and 2 failed with `column "dishes" of relation "takes" does not exist`. That shared database is behind the migrations, and my run left made-up test rows in it. With `TEST_DATABASE_URL` set to my own database, 28 of 28 passed.
- On the combined copy one check in my test failed because of the test itself (it looked for an ID in a money column). Fixed and rerun.

## For whoever merges

- `main` has moved. **`infra/monitoring/README.md` conflicts.** Keep main's new `standin-receiver.py` row, then my rows; drop main's old `backup-drill.sh` and `nightly-backup.sh` rows.
- `healthcheck.sh` and `test.sh` also changed on main. They merge by themselves, and the combined tests above pass.

## What the server must install

In this order (also in `infra/monitoring/README.md`). Nothing is switched on by this work.

1. Deploy, so the migration is applied to `tonightly_staging`. Without it no backup is taken.
2. Make the key (`docs/runbooks/restore.md`, "The key"). **Nilay keeps a second copy off the server.** Without it no backup opens.
3. If photo uploads are on, set `BACKUP_STORAGE_URL` and `BACKUP_STORAGE_KEY` in `monitoring.env`.
4. Needed: `gpg`, `flock`, `openssl`, `python3`.
5. `nightly-backup.sh --apply`, then `backup-drill.sh --apply --from-latest`.
6. After that passes, delete the old unencrypted `nightly/*.dump` files by hand.
7. Install the new cron lines.

## What is left, and the limits

- **`deploy.sh` still writes unencrypted dumps, and `rollback --restore-db` still restores over live data** without the deletion list. It is outside my files. It should be changed next. The runbook says not to use it.
- `docs/ops/STAGING.md`, `docs/runbooks/takedown-drill.md` and `full-disk.md` still describe the old dumps and restore commands. Outside my files.
- Only account deletions are replayed. A single Take, photo, takedown, opt-out or withdrawn consent after the backup comes back. The runbook says to redo them.
- If the database is destroyed, deletions from the last 5 minutes before are lost.
- People without an account (guests, waitlist) are not on the list.
- A restored job queue may send reminders again. The runbook says to read it first.
- Backups and key stay on one server. An off-server copy is not set up.
- The runbook's steps have not been walked on staging, including putting a restored database in use.

## Line for STATUS.md

pt3a (built, not switched on): nightly encrypted backup of database and photos, restore into an empty database only, deleted accounts stay deleted after a restore. Server still needs the migration, a key (copy kept off the server) and the cron lines. Next: stop `deploy.sh` restoring over live data.
