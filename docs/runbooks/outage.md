# Runbook: staging is down, slow or broken

## You are here because

The health check or an alert says `api`, `web`, `database` or `worker` is red, or the queue is late, or a person could not open staging.

Staging is test data only, so nobody loses money. Still fix it fast: it is the place we show Nilay.

## First two minutes (read-only)

Run these on jenga-cloud, from the repo folder.

```bash
bash infra/monitoring/healthcheck.sh                 # which checks are red
bash infra/staging/deploy.sh status                  # are the containers up and healthy
df -h .                                              # is the disk full? (if yes: full-disk.md)
docker inspect supabase_db_tonightly --format '{{.State.Status}}'   # is the database container running
```

Then pick the case:

| What you see | Case |
| --- | --- |
| `database` red, container not running | A. The database is down |
| `database` red, container running | A. The database is down |
| `api` red, `database` OK | B. The API is down |
| `web` red, `api` OK | C. The web app is down |
| `api` and `web` both red, containers are all up | D. The front door |
| `worker` red only | E. The worker is down |
| `queue` or `failed_jobs` or `errors` red, the rest OK | F. Jobs are late or failing |
| Everything red and the server does not answer | G. The server itself |

## Fix

Change nothing until you know the case. Save the logs first if you might want them: `mkdir -p "$HOME/.local/state/plansy-monitoring" && for c in api worker web front; do docker logs --since 30m plansy-staging-$c-1; done > "$HOME/.local/state/plansy-monitoring/incident-logs.txt" 2>&1` (kept on the server only; it can hold test sign-in codes, so never paste it anywhere).

**A. The database is down.** The database lives in the server's Supabase stack, shared with the build. Do not drop or recreate anything.
1. `docker ps -a --filter name=supabase_db_tonightly` shows its state.
2. Not running: `pnpm db:start` from the repo folder starts the stack. It keeps its data.
3. Running but not answering: `docker logs --tail 50 supabase_db_tonightly`. If the log says out of disk, go to [full-disk.md](full-disk.md). If the log shows data corruption, go to [restore.md](restore.md) and do not restart in a loop.
4. When it answers, restart the app containers so they reconnect: `docker restart plansy-staging-api-1 plansy-staging-worker-1`.

**B. The API is down.**
1. `docker logs --tail 80 plansy-staging-api-1`.
2. If it refuses to start with a message naming a setting (for example `SUPABASE_JWT_SECRET` or `API_HASH_KEY`), fix that setting by name in `infra/staging/.env.staging` on the server. Never print the value.
3. If it started failing after a deploy, go back: `bash infra/staging/deploy.sh rollback --apply` (previous images, no rebuild). If a migration broke the data too, see [restore.md](restore.md).
4. Otherwise restart it: `docker restart plansy-staging-api-1`.

**C. The web app is down.** `docker logs --tail 80 plansy-staging-web-1`, then `docker restart plansy-staging-web-1`. If it keeps dying with "out of memory", the 768 MB cap is too small for what the build served: tell Nilay, do not raise it on the shared server without his yes. A bad deploy: `deploy.sh rollback --apply`.

**D. The front door.** `docker logs --tail 50 plansy-staging-front-1`. Port clash on 5188: `ss -ltn | grep 5188`. Another service holds it: do not kill it. Pick another free port in 5180–5189, set `STAGING_PORT` in `.env.staging` and in `monitoring.env`, then `deploy.sh deploy --apply`.

**E. The worker is down.** `docker logs --tail 80 plansy-staging-worker-1`, then `docker restart plansy-staging-worker-1`. Jobs that were running are freed by the next worker after 10 minutes. Nothing is lost: jobs sit in `public.jobs`.

**F. Jobs are late or failing.** The failed kinds are in the check line. Look at the errors, which carry IDs only:
```bash
docker exec -i supabase_db_tonightly psql -U postgres -d tonightly_staging -c \
  "select id, kind, attempts, left(last_error, 120) as error from public.jobs where state = 'failed' or attempts >= max_attempts order by updated_at desc limit 10"
```
`plan.deadline` or `plan.lock_confirm` here means a plan is past its deadline and still open. The worker tries it again every 5 minutes, so fix the cause and the plan locks by itself; the alert then says RECOVERED. If the plan's own time has started by then, it does not lock and nobody is told "It's on": the job ends as `started`, the plan's own chat says once that its time came, the alert still says RECOVERED, and the plan stays open for its organiser.

One kind failing over and over is a code or provider fault: note the kind and error text in `STATUS.md` and tell the owner of that area. Many kinds failing is usually the database or the disk (cases A or [full-disk.md](full-disk.md)). A queue that is only slow and not failing usually means the worker is busy or small: check `worker` first.

**G. The server itself.** If SSH does not answer, it is not something a script can fix. Tell Nilay. The cron that sends alerts lives on that server, so you may hear about this from a person and not from an alert (this is why the optional dead-man's switch exists; see `infra/monitoring/README.md`).

## Check it worked

```bash
bash infra/monitoring/healthcheck.sh
```

Every line `OK` (a `WARN` about `backup` or `drill` is fine here). Then open `http://127.0.0.1:5188` through the SSH tunnel and sign in with a fake number. The alert system sends a `RECOVERED` message by itself when the next cron tick is clean.

## Tell people

- Staging down for more than 30 minutes during working hours: tell Nilay what and why, in one message.
- Always add one line to `STATUS.md`: time, what broke, what fixed it.
- Never message real users from staging. There are none.

## Production later

Production will have an outside uptime check and a status page. Do not announce an outage to real users without Nilay's yes: wording about money, data and sign-in belongs to him.

## Walked once

Not yet. When walked on staging: date, who, minutes taken, what was wrong in this page.
