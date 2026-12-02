# Runbook: the server disk is full or nearly full

## You are here because

The health check says `disk` is `WARN` (80 %) or `FAIL` (90 %), a build failed with "no space left on device", or Postgres or a container is crashing and the log says it cannot write.

This is urgent: a database that cannot write can stop and, in a bad case, need a restore. Act on a `FAIL` at once.

The server is shared with the build sessions. Free only what is ours or what is safe cache. Never delete another session's folder.

## First two minutes (read-only)

```bash
df -h .                                                  # how full
docker system df                                         # images, containers, volumes, build cache
du -sh infra/staging/backups 2>/dev/null                 # our backups
du -sh infra/staging/backups/* 2>/dev/null | sort -h | tail -5
du -xh --max-depth=1 "$HOME" 2>/dev/null | sort -h | tail -8     # what else is big
```

Find the biggest piece. Free in the order below, **safest first**, and re-run `df -h .` after each step. Stop as soon as there is comfortable room (below 70 %).

## Fix (safest first)

1. **Old drill files.** `ls -la infra/staging/backups/drill/`. Anything there is a left-over from a failed drill. Delete the files: `rm -- infra/staging/backups/drill/*.dump`. Also look for a left-over scratch database (`tonightly_staging_drill`) and drop it if the drill is not running (see [restore.md](restore.md)).
2. **Docker build cache.** Safe: only the next build is slower. `docker builder prune -f`.
3. **Dangling images** (old layers with no name). Safe: `docker image prune -f`. This does **not** touch `plansy-staging-*:current` or `:previous`, which `rollback` needs.
4. **Backups beyond what we need.** Keep at least the newest 3. `nightly-backup.sh` and `deploy.sh` already keep 7, but they only prune after they write a new dump, and on a full disk that dump fails. So list the older ones and delete them by hand, oldest first, after looking at the names:
   ```bash
   ls -1t infra/staging/backups/*.dump | tail -n +4        # everything after the newest 3: read this list
   ls -1t infra/staging/backups/*.dump | tail -n +4 | xargs -r rm --
   ```
   Do not delete the newest backup, and do not delete anything in `set-aside/` or `broken/` until the person looking into that incident says so. If each dump is large, lower the number kept for good: set `KEEP_BACKUPS=4` in `infra/monitoring/monitoring.env` and in `infra/staging/.env.staging`.
5. **Container logs.** Check the biggest: `sudo du -sh /var/lib/docker/containers/*/*-json.log | sort -h | tail -3` (needs the server's admin). If one is huge, find out why it is noisy first: a loop of errors is the real fault ([outage.md](outage.md)). Then ask the server's admin to rotate it. Do not truncate a log you have not read.
6. **Still not enough? Stop and ask Nilay.** The server needs more disk, or another session's folders need clearing. That is his call.

**Never do these:**
- `docker system prune -a --volumes`, or `docker volume prune`: this deletes the database volumes of the Supabase stack, which hold the build's data too.
- Delete `plansy-staging-*:previous` images (rollback goes away).
- Delete files in `/var/lib/postgresql` or the Supabase volume by hand.
- `pkill`, `killall`, or stopping the Supabase stack to "free memory". Stop only the PID or container you started.
- Remove other sessions' work folders or `node_modules` without their owner.

## After the disk has room

Postgres may have stopped or gone read-only while the disk was full.
```bash
docker ps --filter name=supabase_db_tonightly
docker logs --tail 40 supabase_db_tonightly
```
If it is down, `pnpm db:start`. If its log shows corruption, go to [restore.md](restore.md) and do not restart in a loop. Then restart the app containers so they reconnect:
```bash
docker compose -f infra/staging/compose.yaml --project-directory infra/staging restart api worker
```
Jobs that failed while the disk was full show up under `failed_jobs`: see [outage.md](outage.md), case F.

## Check it worked

```bash
df -h .
bash infra/monitoring/healthcheck.sh       # disk below 80 %, everything else OK
```

## Tell people

If you had to ask for more disk or delete anything that was not ours: tell Nilay what and why. One line in `STATUS.md` with the % before and after.

## Stop it coming back

- The disk check alerts at 80 %, before it is a problem. Do not raise the limit to silence it.
- Once a month: `docker image prune -f` and `docker builder prune -f` when no build is running.
- If backups are what grow, lower `KEEP_BACKUPS` (step 4). If images grow, the staging images are large on purpose for now (`docs/ops/STAGING.md`, known limits); slimming them is a later job.

## Production later

Production disk is managed: set an alert at 70 % and a plan for growth before launch. Database size and backups are a budget line (plan/08): ask Nilay before buying storage.

## Walked once

Not yet. When walked on staging (use the read-only steps, plus step 1 and 2): date, who, minutes taken, what was wrong in this page.
