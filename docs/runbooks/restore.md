# Runbook: restore the staging database and photos

## You are here because

One of these:

- A migration or a bug damaged data in `tonightly_staging` (wrong or missing rows, a failed migration).
- The `tonightly_staging` database is gone or will not start and [outage.md](outage.md) sent you here.
- Photos were lost from the photo store.
- The health check says `backup`, `deletions` or `drill` is red, and you want to know your backups still work.

Testers are real people from now on. A restore must never bring back someone who was deleted.

## First two minutes (read-only)

```bash
ls -lt infra/staging/backups/nightly/                 # the nightly backups, newest first
bash infra/monitoring/verify-backup.sh --all          # every backup: OK or FAIL
bash infra/monitoring/deletion-list.sh show           # when the list was last copied, and what is on it
bash infra/monitoring/healthcheck.sh                  # what is red
tail -3 infra/staging/backups/drill-log.tsv           # the last drill: time, PASS or FAIL, seconds
```

Decide:

| Situation | Go to |
| --- | --- |
| The new version is bad, the data is fine | `bash infra/staging/deploy.sh rollback --apply`, then you are done |
| The data is damaged, or the database is gone | "Restore" below |
| Photos were lost, the database is fine | "Only the photos" below |
| A bug or a migration removed accounts | "A bug removed accounts" first, then "Restore" |
| You only want to know the backups work | "Backups and the drill" below |

## The rules

- **A restore only goes into an empty database.** `restore.sh` creates it, or takes one that holds nothing at all. It refuses anything else. You never restore over the damaged one: you keep it, and swap the names at the end.
- **A database is never half restored under the name you gave.** The script builds `<name>_restoring` and renames it to `<name>` only when every step has passed. An empty `<name>` you made yourself is dropped at that last step and replaced.
- **The deletion list is applied after every restore.** `restore.sh` does it itself. If you ever restore any other way, run `bash infra/monitoring/deletion-list.sh apply --db <database> --apply` before anyone can reach that database.
- **Never restore over the running database**, with `pg_restore --clean` or any other way: it knows nothing about the deletion list. `deploy.sh rollback --restore-db` used to do that; it now refuses and sends you here.
- **`restore.sh` does not take a `deploy.sh` dump** (`infra/staging/backups/*.dump`). Those are plain files for a look at the data just before a deploy, and are gone after 7 days.

## Restore

Dry run first: without `--apply` the script lists its steps and touches nothing.

```bash
ls -lt infra/staging/backups/nightly/                                    # pick the newest from BEFORE the damage
docker stop plansy-staging-api-1 plansy-staging-worker-1                 # no more writes
bash infra/monitoring/restore.sh --into tonightly_staging_new --from infra/staging/backups/nightly/<chosen>.backup.gpg          # plan
bash infra/monitoring/restore.sh --into tonightly_staging_new --from infra/staging/backups/nightly/<chosen>.backup.gpg --apply  # do it
```

Add `--photos skip` when the photo store is fine (it usually is when only the database broke). Without it the store must be empty.

It checks the backup, copies the newest deletion list out of the running database, restores, compares every table's row count and the rights with the backup's own, puts the contact key back, deletes again every account and guest on the list, and puts the photos back without theirs. Only then does it give the database the name you asked for. It ends with `Restored into ...` and exit code 0.

### It stopped

Anything else is a failed restore: `######## RESTORE FAILED ########`, a `STOP:` line with the reason, and an exit code that is not 0. Nothing is under the name you gave (an empty database you made yourself is still empty), `<name>_restoring` is dropped, and the damaged database is untouched. Fix the reason and run the same command again. If photos had already been put back, empty the photo store first or add `--photos skip` and restore them later ("Only the photos").

- **`<name>_restoring already exists`:** a run was killed (or is still going). It may be half restored and hold deleted people. When no restore is running, drop it: `docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "drop database tonightly_staging_new_restoring with (force)"`.
- **`could not be given the name`:** every step passed and `<name>_restoring` is whole and kept. Close what is connected, then rename it with the line the script prints.
- **`could not resize shared memory segment`:** the database container has 64 MB of shared memory and a parallel build of a search index needs more. `restore.sh` and the drill build indexes with one process (`max_parallel_maintenance_workers=0`, on their own connection only). If you run `pg_restore` by hand, set it too: `-d "dbname=<name> options='-c max_parallel_maintenance_workers=0'"`.

### The rights differ

The script stopped with "the rights differ from the backup's own". The rows are fine, but the restored database would let somebody do more, or less, than the real one. The lines above the message say what is missing (`only in the backup`) or extra (`only in the restore`).

- Missing: a newer migration set a right outside our own schemas, and a dump does not hold those. Find the statement in `supabase/migrations/`, add a `put_back` line for it in `restore.sh`, step 4, and run again.
- Extra: the database you named was not freshly made, or Supabase itself changed. Let the script create the database. If the line is still there, ask Nilay. Do not put the database in use.

The weekly drill restores the newest backup the same way, so this shows up there first.

### Put the restored database in use

Only when the script ended with `Restored into ...`. The damaged database is kept, under another name.

```bash
docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "alter database tonightly_staging rename to tonightly_staging_broken"
docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "alter database tonightly_staging_new rename to tonightly_staging"
docker exec -i supabase_db_tonightly psql -U postgres -d tonightly_staging -c "select kind, state, count(*) from public.jobs where state not in ('done','cancelled','failed') group by 1,2 order by 1,2"
```

Read that last list **before you start the containers**: the restored database holds the jobs that were waiting at backup time, and the worker will run them (reminders and invites could go out again). Then:

```bash
bash infra/staging/deploy.sh deploy --apply     # starts the containers again and applies newer migrations
```

(If `tonightly_staging` is gone altogether, restore `--into tonightly_staging` and skip the two renames.)

Drop `tonightly_staging_broken` once you know the cause. **It may hold people who have since been deleted**, so do not keep it longer than a week.

### What a restore does not bring back or undo

Everything written after the backup is lost, except the deletion list. In particular, check by hand:

- Takedowns: **before you restore**, save the list of what was removed since the backup, and re-run it afterwards ([takedown-drill.md](takedown-drill.md), "Backups and restore").
- Opt-outs ("STOP") and withdrawn consents received after the backup: do them again.
- Single things a person removed after the backup (a Take, a photo): they are back.
- Sign-ins ended after the backup work again. To sign everyone out: `update public.api_sessions set revoked_at = now(), revoked_reason = 'account' where revoked_at is null;`
- Waitlist entries erased by hand after the backup: erase them again.

Guests with only a plan link who deleted their own data after the backup are on the deletion list, so `restore.sh` deletes them again. A name the organiser typed goes back to being only that name. A guest the organiser removed or let go after the backup is back on the plan as they were: they did not ask to be deleted, and the organiser can remove them again.

## Only the photos

The script puts photos back only as part of a restore into a new database. To get the files of one backup into an **empty** photo store while keeping the database, restore with photos into a spare database and then drop that database:

```bash
bash infra/monitoring/restore.sh --into tonightly_photos_tmp --apply
docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "drop database tonightly_photos_tmp with (force)"
```

A photo of someone deleted after the backup is left out, because the deletion list is applied first.

## A bug removed accounts

Every account row that goes is noted on the deletion list, also when a bug did it. `restore.sh` then stops: "the list would delete N of M accounts". If nobody asked for that:

```bash
bash infra/monitoring/deletion-list.sh forget --after 2026-12-23T09:30Z            # the time the damage started (UTC); plan
bash infra/monitoring/deletion-list.sh forget --after 2026-12-23T09:30Z --apply
```

Then restore. Anyone with an account who really asked to be deleted after that time must be deleted again by hand. Guests stay on the list.

## A damaged deletion list

`sync` refuses to write over a list it cannot read, and `restore.sh` refuses to restore without a good one. If the database it was copied from is healthy, move the bad file aside and copy it again (the database holds the last 45 days):

```bash
mv infra/staging/backups/deletion-list.gpg infra/staging/backups/deletion-list.bad
bash infra/monitoring/deletion-list.sh sync --apply
```

If both are gone, do not restore. Ask Nilay: the only other record is the audit log in any copy of the newest database.

## The key

Backups and the deletion list are encrypted with one passphrase file on the server (`~/.config/plansy/backup.key`, or `BACKUP_KEY_FILE`). Make it once:

```bash
mkdir -p ~/.config/plansy && (umask 077; openssl rand -base64 48 | tr -d '\n' > ~/.config/plansy/backup.key; echo >> ~/.config/plansy/backup.key)
```

**Nilay keeps a second copy somewhere off the server** (a password manager). Without the key no backup can be opened. The key never goes into git, chat or a ticket.

## What is in a backup, and when old ones go

One file, `plansy-<database>-<UTC time>.backup.gpg`, with its checksum beside it:

- the database: our own schemas (`infra/monitoring/schemas.sh`), not Supabase's `auth` schema;
- the number of rows in every table, taken at the same moment as the dump;
- the rights a dump can lose: default privileges, who may use each schema, and the row policies;
- the database's own secrets (the key that seals phone numbers);
- every file in the photo store, when photos are switched on.

**Old backups:** after each good new backup the newest 7 are kept, and none older than 30 days except the newest one. A backup that fails removes nothing. **Deletion list:** random IDs and dates only (accounts, and guests with only a plan link who deleted their data), kept 45 days; a backup 45 days old or more is never restored.

**`deploy.sh` dumps:** the plain dump written before each deploy is readable by its owner only. The newest 7 are kept, and none older than 7 days: `deploy.sh` and the nightly backup both remove them.

## Backups and the drill

```bash
bash infra/monitoring/nightly-backup.sh --apply            # take one now (it checks itself)
bash infra/monitoring/verify-backup.sh --all               # every backup is whole
bash infra/monitoring/backup-drill.sh --apply              # fresh dump -> scratch database -> every table's row count compared
bash infra/monitoring/backup-drill.sh --apply --from-latest # really restore the newest backup, then drop it
```

A damaged or cut-short backup is caught three times: when it is written (read back in full before it is kept), every 5 minutes by the health check (the newest nightly backup against its checksum, whatever `.dump` files are there), and weekly by `verify-backup.sh --all` and the drill.

The drill writes a line to `infra/staging/backups/drill-log.tsv`: time, `PASS`, `FAIL` or `NOTRUN` (it could not start), seconds, mode, size, note. The seconds are the restore time to quote. The drill creates and drops only `tonightly_staging_drill`; it refuses if that exists already.

If the drill says FAIL, or the health check shows `backup` or `drill` red (for `deletions`, run `bash infra/monitoring/deletion-list.sh sync --apply` and read what it says):

1. Read the reason on the `STOP:` or `FAIL` line.
2. `tonightly_staging_drill` or `tonightly_staging_drill_restoring` left behind? Look at it, then drop it: `docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "drop database tonightly_staging_drill with (force)"`.
3. Take a new backup and run the drill with `--from-latest`. Passing means the older file was the bad one.
4. Until a drill passes, treat the backups as untrusted. Tell Nilay.

## Check it worked

```bash
bash infra/monitoring/healthcheck.sh
bash infra/staging/deploy.sh status
```

All `OK`. Then open staging and sign in with a fake number. Take a new backup.

## Tell people

- Say what was restored (which backup, its time) and what was lost (everything after it): one line to Nilay and one line in `STATUS.md`.
- If data was shown to the wrong people or left the server, this is a breach, not only a restore: stop and tell Nilay at once (the Data Protection Act gives 72 hours).

## Production later

Production gets managed daily backups and a drill before the beta (plan/01, plan/06). Those backups must also follow the deletion list after a restore.

## Walked once

Not yet. When walked on staging: date, who, restore seconds from the drill log, what was wrong in this page.
