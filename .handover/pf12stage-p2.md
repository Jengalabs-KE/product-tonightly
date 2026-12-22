# pf12stage-p2: put today's main on Plansy staging (second try)

Status: finished
Model: Claude Sonnet 5.6, effort medium
Run: pf12stage-p2-a1

## Founder said
(nothing yet)

## Result in short (22 Dec 2026)
Staging now runs `5b91e063` with all 125 migrations. Every step 8 check passed. No rows were lost. One thing went wrong on the way and was fixed (below).

## What went wrong, and the fix
- The run's shell sets `COMPOSE_PROJECT_NAME=jl-pf12stage-p2-a1`. It overrides `name: plansy-staging` in `compose.yaml`. So `deploy.sh deploy --apply` built the images, backed up and ran the 48 migrations, then started a **second stack** (`jl-pf12stage-p2-a1-*`). Its front door failed: port 5180 was taken. The script stopped there.
- The stray API and worker ran against `tonightly_staging` for about 6 minutes (22:14 to 22:20 EAT). I removed that stack (all of it was made by this run). No job since 19:14 UTC has an error or a failed state. SMS was `mock` and there are no devices, so nothing was sent. The stray containers' logs went with them and were not read.
- The old app ran on the new database from the migrations until about 22:21 EAT.
- I did not rerun the script: it would have tagged the new images as `:previous` and lost the way back. I ran the script's last step by hand: `COMPOSE_PROFILES=public docker compose -p plansy-staging --env-file .env.staging -f compose.yaml ... up -d --no-build --remove-orphans`. The front door and tunnel were not recreated, so the public link is the same.
- **Follow-up (not done, outside this part's files):** `infra/staging/deploy.sh` should pass `-p plansy-staging`, so an outside setting cannot send a deploy to another project.

## Before and after
| | Before | After |
|---|---|---|
| Staging checkout | `3d4154c7`, clean, detached | `5b91e063`, clean, detached |
| API/worker image | `0c5d06a5d75f` | `e045d728f0c1` |
| Web image | `7efb84811e48` | `728c0ba5e6ca` |
| Migrations applied | 77 (newest `20261212090000_pp46_01_text_hold`) | 125 (newest `20261215900000_pb2b_01_plus_open_requests`) |
| Containers | api (healthy), worker, web, front (127.0.0.1:5180), tunnel | same five; api healthy, 0 restarts |

`:previous` tags point at the old images (`0c5d06a5d75f`, `7efb84811e48`).

Row counts (before -> after): places 57,837; place_field_values 533,007; place_external_ids 57,837; place_sources 57,837; users 7; auth.users 7; plans 4; votes 19; pitches 13; devices 0 (all unchanged). app_config 73 -> 74; job_schedules 12 -> 13; sources 11 -> 15; storage.buckets 5 -> 6.

## Commit chosen
`5b91e063`: it has the `pf12img` build fix and adds no migration after `94c1f241`. The next commit, `74276beb` (pf23), adds `20261222120000_pf23_01_save_things`, which PF11 did not try. So pf23 and the later commits are **not** on staging.

## Checks
- `/_api/health` 200 (`database: ok`, worker seen), through port 5180 and through the public tunnel.
- Web: home, a place page and `/explore` open. A screenshot of `/explore` shows Nairobi places. `/_api/places?q=java` returns places.
- Logs, 5 minutes from 19:21 UTC: no errors in API or worker. Two expected warnings at start: seeded sign-in is on; `GUEST_GATEWAY_SECRET` is not set.
- Jobs run: `notify.drain`, `notify.reminders`, `ranking.refresh_dirty` all done.
- Disk: 49 GB free before, 43 GB after.

## Backups (kept)
In `~/Work/wt/product-tonightly/staging/infra/staging/backups/`:
- **Full, this run:** `pf12stage-p2-20261222/tonightly_staging-full.dump` (all schemas, taken 19:09 UTC, folder 700, file 600, ignored by git). `pg_restore --list` shows 4745 entries, a full read of the file passed, and the checksum matched. No restore was tried.
- The script's own (app schemas only), 19:14 UTC, before the migrations: `tonightly_staging-20261222T191424Z.dump`.
- p1's full backup in `pf12stage-20261222/` is still there. No older backup was removed.

## How to go back
In the staging checkout, in a shell where `COMPOSE_PROJECT_NAME` is **not** set (`env -u COMPOSE_PROJECT_NAME ...`):
1. `bash infra/staging/deploy.sh rollback --apply` (old images).
2. `git checkout --detach 3d4154c7`.

Only if data is damaged, add `--restore-db` to step 1. It restores the newest top-level dump (app schemas only), so the new `storage.buckets` row and, likely, the new tables would stay. Old code on the new database ran only for the few minutes above and was not checked.

## Not checked
- Sign-in, plans, votes, Ask Tilly and other write paths. No test suites (per the brief).
- Pages through the public link in a browser (only its health check).
- `rollback` and both restores.
- Tilly's model hosts: `TILLY_MODEL_PROVIDER` is not set, so the rules answer.
