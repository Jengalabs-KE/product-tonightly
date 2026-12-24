# pxrestore

Status: finished

Ran as: the model the brief set, effort medium (as the brief set).

## The exact command to restore

From the repository root on the server. The first line is a dry run.

```bash
ls -lt infra/staging/backups/nightly/        # pick the newest backup from BEFORE the damage
docker stop plansy-staging-api-1 plansy-staging-worker-1
bash infra/monitoring/restore.sh --into tonightly_staging_new --from infra/staging/backups/nightly/<chosen>.backup.gpg
bash infra/monitoring/restore.sh --into tonightly_staging_new --from infra/staging/backups/nightly/<chosen>.backup.gpg --apply
```

Add `--photos skip` when the photo store is fine. It worked only if it ends with `Restored into ...` and exit code 0.
Then follow "Put the restored database in use" in `docs/runbooks/restore.md` (the two renames, then the containers).

## The fault, reproduced

On the local database image (64 MB `/dev/shm`), a database from every migration plus 6000 made-up places with search
vectors. The unchanged `restore.sh` stopped with:

`could not resize shared memory segment "/PostgreSQL.…" to 64007392 bytes: No space left on device`

Confirmed cause: rebuilding `ranking.place_docs_embedding_idx` (HNSW) fails with the default 2 parallel maintenance
workers and succeeds with `max_parallel_maintenance_workers=0`.

A second fault showed up: given an existing empty database, the old script left it half restored under that name.

## What changed

- `backup-lib.sh`: one setting, `-c max_parallel_maintenance_workers=0`, on `pg_restore`'s own connection. Server settings are not changed.
- `restore.sh` and both modes of `backup-drill.sh` (the weekly proof) use it.
- `restore.sh` now builds `<name>_restoring` and renames it to `<name>` only after every step has passed.
  A failure prints `RESTORE FAILED`, exits non-zero and drops `<name>_restoring`.
- **The old database:** a database that holds anything is still refused and never touched. You keep the damaged one
  by renaming it, as the runbook says. An existing **empty** `<name>` is dropped at the last step and replaced.
- If only the last rename fails, `<name>_restoring` is whole, is kept, and the script says how to rename it.
- A `<name>_restoring` left by a killed run stops the next run, for a person to look at and drop.
- `deletion-list.sh`: `--db` takes names up to 61 characters, so the longer working name fits.
- New test `infra/monitoring/test-restore-shm.sh`. Runbook and monitoring README updated.

## Tests run

Local containers and made-up data only. The full suite was not run.

- `test-restore-shm.sh`: `Result: 17 passed, 0 failed`
- The same test on the scripts from `origin/main`: `Result: 8 passed, 9 failed`
- `test-backup.sh`: `Result: 100 passed, 0 failed`
- `test.sh`: `Result: 91 passed, 0 failed`
- By hand: a connection held on the empty target gave exit 1 and kept the whole `_restoring` database. A TERM at
  five moments during the restore step gave exit 143 and left no database. The first try of this left an empty
  `_restoring` behind; fixed before these five.

## Done when

- restore.sh and the weekly proof set it themselves: done.
- A stopped restore says so loudly, exits non-zero: done.
- Never a half-restored database under the real name: done (build under another name, rename when whole).
- Say what happens to the old database: done (above).
- A test restores a big enough database at 64 MB and fails without the fix: done (17/0 with, 8/9 without).
- Exact restore command in the hand-over: done (above).

## Known limits

- Nothing was run against staging or any hosted database.
- Indexes are now built by one process, so a large restore takes longer. Not timed on real-size data.
- A `kill -9` or a container stop can leave `<name>_restoring` behind (never `<name>`).
- As before: if a restore fails after photos were put back, the photo store is no longer empty. The runbook says what to do.
- `test.sh` can hang if its input is left open (a stand-in `curl` reads it). Run it with `</dev/null`. Not changed.
- `scripts/db-start.sh` stopped here on a machine with no Supabase network yet; I created the network by hand. Not changed.
- `test-restore-shm.sh` needs the database container and takes about 3 minutes. It is not wired into any workflow.

## For the merge session

- The assigned branch name carries an AI vendor's name, which rule 8 forbids. Rename it or land the commits without it.
- `origin/main` moved during the session (stack-h). No shared files with this work; a trial merge is clean.
