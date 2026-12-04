# Runbook: restore the staging database

## You are here because

One of these:

- A migration or a bug damaged data in `tonightly_staging` (wrong or missing rows, a failed migration).
- The `tonightly_staging` database is gone or will not start and [outage.md](outage.md) sent you here.
- The health check says `backup` or `drill` is red, and you want to know your backups still work.

Staging holds test data only. The goal is a working staging in minutes, not a perfect copy.

## First two minutes (read-only)

```bash
ls -lt infra/staging/backups/ | head            # the deploy.sh backups, newest first
ls -lt infra/staging/backups/nightly/           # the nightly backups, newest first
bash infra/monitoring/healthcheck.sh            # what is red
tail -3 infra/staging/backups/drill-log.tsv     # the last drill: time, PASS or FAIL, seconds
```

Decide:

| Situation | Go to |
| --- | --- |
| The new version is bad, the data is fine | `bash infra/staging/deploy.sh rollback --apply`, then you are done |
| A migration broke the data, and the newest backup is from before it | Case 1 |
| The newest `deploy.sh` backup already holds the damage, and an older one is clean | Case 2 |
| A nightly backup is the best one (it is newer than the last `deploy.sh` backup and from before the damage) | Case 4 |
| The database is gone | Case 3 |
| You only want to know the backups work | "Backups and the drill" below |

Backups are taken by `deploy.sh deploy` (before it applies new migrations, in `infra/staging/backups/`) and by `nightly-backup.sh` (every night, 7 kept, in its own folder `infra/staging/backups/nightly/`, so it never counts as the pre-deploy backup and never prunes it). There is no point-in-time recovery on staging: you get back the state at the time of the backup you choose, and lose what came after.

## Fix

Always dry-run first: every command below that has a script shows its plan if you leave out `--apply`.

**Case 1. Newest backup is from before the damage.**
```bash
bash infra/staging/deploy.sh rollback --restore-db            # read the plan
bash infra/staging/deploy.sh rollback --restore-db --apply    # previous images + newest backup; stops api and worker first
```
This is the same restore the drill rehearses.

**Case 2. The newest backup already holds the damage.** `--restore-db` always takes the newest file, so move the bad ones out of the way (set aside, not deleted), then use Case 1.
```bash
mkdir -p infra/staging/backups/set-aside
mv infra/staging/backups/<newer-bad-file>.dump infra/staging/backups/set-aside/   # one file at a time; look at the names and times first
```
Pick the newest backup whose time is **before** the damage. Keep the set-aside files until you know the cause; they are evidence.

**Case 3. The database is gone.**
```bash
bash infra/staging/deploy.sh init --apply     # builds an empty tonightly_staging from every migration
docker stop plansy-staging-api-1 plansy-staging-worker-1
docker exec -i supabase_db_tonightly pg_restore -U postgres --clean --if-exists --no-owner -d tonightly_staging < infra/staging/backups/<chosen>.dump
bash infra/staging/deploy.sh deploy --apply   # starts the containers again and applies any newer migrations
```
`init` refuses to run if the database exists, so it can never overwrite staging.

**Case 4. Restore a chosen nightly dump.** `deploy.sh rollback --restore-db` reads only `infra/staging/backups/*.dump`. It never sees `infra/staging/backups/nightly/`. So a nightly dump is restored by hand. Pick the file with `ls -lt infra/staging/backups/nightly/`; take the newest one from **before** the damage.
```bash
docker stop plansy-staging-api-1 plansy-staging-worker-1
# keep a copy of the broken state first (see "Before any restore" below)
docker exec -i supabase_db_tonightly pg_restore -U postgres --clean --if-exists --no-owner -d tonightly_staging < infra/staging/backups/nightly/<chosen>.dump
bash infra/staging/deploy.sh deploy --apply   # starts the containers again and applies any newer migrations
```
The dumps hold only our own schemas (`schemas.sh`), not Supabase's `auth` schema, so accounts in `auth.users` stay as they are. **This case has not been walked on staging.** The `pg_restore` line was tried on a throwaway Postgres in `test.sh` (rows deleted, nightly dump restored, rows back, exit 0). It was not tried on the Supabase image. If it prints errors, read them before you start the containers.

**Before any restore that overwrites a live database**, keep a copy of the broken state so nobody loses the evidence. Put it outside the folder that `--restore-db` reads:
```bash
mkdir -p infra/staging/backups/broken
docker exec supabase_db_tonightly pg_dump -U postgres -Fc -d tonightly_staging > infra/staging/backups/broken/broken-$(date -u +%Y%m%dT%H%M%SZ).dump
```
(Do not use `nightly-backup.sh` for this: it keeps only 7 nightly dumps, so it would delete the oldest good one.)

## Check it worked

```bash
bash infra/monitoring/healthcheck.sh
bash infra/staging/deploy.sh status
```

All `OK`. Then open staging through the tunnel and sign in with a fake number. Run `bash infra/monitoring/backup-drill.sh --apply` so a fresh PASS is on record.

## Backups and the drill

The drill proves a backup can be restored, and how long it takes. Run it after setting staging up, then weekly (cron) and after any change to how backups are made.

```bash
bash infra/monitoring/backup-drill.sh                       # dry run: 9 steps, touches nothing
bash infra/monitoring/backup-drill.sh --apply               # fresh dump -> scratch database -> every table's row count compared
bash infra/monitoring/backup-drill.sh --apply --from-latest # the newest real backup instead of a fresh dump
```

A fresh drill fails on any row-count difference. `--from-latest` compares against live staging, which has moved on, so a table that has rows now but none in the backup (new since the backup) is printed as a `LOST` note and the drill still passes. It fails on a `pg_restore` error outside the allow-list (this is what catches a cut-off file) and on a restore with no tables.

It writes a line to `infra/staging/backups/drill-log.tsv`: time, `PASS`, `FAIL` or `NOTRUN` (it could not start: not a failed restore), seconds, mode, size, note. The seconds are the restore time to quote. The drill creates and drops only `tonightly_staging_drill`; it refuses if that exists already.

Accounts: the backup holds our own schemas, not Supabase's `auth` schema. So the drill restores tables and rows first, copies the account ids (the id only, no phone or email) from the restored `public.users` into the scratch `auth.users`, and then restores indexes and foreign keys. A line `filled auth.users (id) from public.users (id): N row(s)` shows it. `STOP: could not fill ...` means a new foreign key points at a table the scratch database does not have: the drill needs a fix, the backup itself may be fine.

If the drill says FAIL, or the health check shows `drill` red:
1. Read the reason printed on the `STOP:` line and the first `pg_restore` errors.
2. `tonightly_staging_drill` left behind? Look at it, then drop it by hand: `docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "drop database tonightly_staging_drill with (force)"`.
3. Take a new backup (`bash infra/monitoring/nightly-backup.sh --apply`) and run the drill with `--from-latest`. Passing means the older file was the bad one. Failing means the way backups are made or restored needs a fix.
4. Until a drill passes, treat the backups as untrusted. Tell Nilay.

## Tell people

- Say what was restored (which backup, its time) and what was lost (everything after it). On staging that is test data: one line to Nilay and one line in `STATUS.md`.
- If real personal data was ever in staging, this is a breach, not a restore: stop and tell Nilay.

## Production later

Production gets managed daily backups and a drill before the beta (plan/01, plan/06). Restore time and data lost since the last backup become promises there, so write the staging drill time in `STATUS.md` as the first number.

## Walked once

Not yet. When walked on staging: date, who, restore seconds from the drill log, what was wrong in this page.
