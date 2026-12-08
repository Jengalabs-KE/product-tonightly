# Hand-over: ps212 review, round 1

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/ps212-rev1-a1-4i9244
Report: `.review/ps212-r1.md`. 15 findings: 0 blockers, 4 majors, 11 minors. Verdict: fix needed.

## What I reviewed

`git diff cee1baedf65599ede387cf821786a7c31bc33c7e...origin/oracle/ps212` (29 files), plus `.handover/ps212-build.md`.
I also read the code the change calls: services/ingest (run-nairobi.sh, bin/run.sh, cli.py, refresh.py, Dockerfile), services/discovery (tick.sh, install-cron.sh, cli tick, writer.py), the worker (worker.ts), b25 search docs, b21 admin_remove_listing, b08 purge_discovery_source and infra/monitoring/alert.sh.

## Round 1 earned (decision 144 (6))

- The build brief's "Done when" had a test per edge case: yes (copied in my brief).
- The builder ran the touched tests plus api typecheck and lint, and pasted the output in `.handover/ps212-build.md`: yes.
- The builder's self-check and known limits are there: yes.

## Build "Done when", checked against the diff

- A failing job is retried, then alerts once, and the next success says recovered: met (run-job.sh, test.sh). See 5: the tick's own webhook fires on every try.
- A second start of a running job does nothing: met (flock). See 1: on a timeout the container keeps running, so the next try overlaps it.
- Places weekly, events daily, trends hourly; installing twice changes nothing; other crontab lines kept: met in normal use. See 7: markers in the wrong order lose lines. See 2: the places job uses the wrong command.
- At 80% disk a download job does not start and alerts: met for the repo filesystem. See 8: Docker's data root is not checked.
- A stale job turns its health line red: met. See 6: a long night tick turns it red falsely. See 14: JOBS_STATE_DIR mismatch.
- After the takedown nothing serves the item, and a re-import does not revive it: met for serving. See 4: the discovery store keeps the text. See 9: re-import only tested under the same id. See 10 and 11.
- The runbook names the exact commands to switch on and off: met. See 15: the migration step is missing.

## The builder's three known limits, judged

- Text left in `discovery_items.payload`: major (finding 4). A source purge already empties these rows, so the listing takedown should too.
- The bare search doc (name, category, area): accepted. It mirrors the bare row that admin_remove_listing keeps, and every read filters it out. The check itself is narrow (finding 10).
- Users' own lists not checked: minor (finding 11). Nothing serves them today.
- Worker down: the removal is synchronous (reads hide the listing at once). The health check's `worker` line goes red after 120 s, and failed jobs show on the `queue` line. Only the search-doc text waits for the worker. Acceptable.

## Other questions from the brief, answered

- `tick.sh` exit code: its only callers are job-events.sh and the old discovery cron line. Cron ignores the code, so nothing breaks.
- `jobs.env` is git-ignored (infra/jobs/.gitignore).
- Run records, logs and alerts carry no secrets. The one leak is the process list (finding 3).
- Pruning deletes only top-level files in services/ingest/data, which the importers write. Subfolders such as refresh/ are left alone.
- refresh_dirty overlap: one queued job per dedupe key, and the advisory lock runs one at a time. The migration is a plain insert with `on conflict do nothing`, so it is safe on a running database. Cost: about 1,440 small jobs a day, cleaned after 7 days. See 13 for the missing lock timeout.
- Cron PATH: every tool the jobs call (flock, timeout, df, docker, curl) is in /usr/bin, and discovery runs from its own .venv path. No problem.
- Stale lock after a kill or reboot: flock is released when the process dies, so no stale lock.

## Tests run (in this session)

- `timeout 900 bash infra/jobs/test.sh`: pass. `infra/jobs tests: 59 passed, 0 failed`
- `timeout 900 bash infra/monitoring/test.sh`: pass. `Result: 63 passed, 0 failed` (part 2 ran on local Postgres 16 binaries)
- `pnpm install --frozen-lockfile`: packages installed. pnpm then exited 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts), an environment matter.
- `pnpm turbo run lint typecheck --filter=@tonightly/api`: could not run here ("Exec format error" spawning the huddle-engine build). I built `@tonightly/huddle-engine` and `@tonightly/geo` with `pnpm --filter ... build`, then:
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/api lint`: pass (`eslint .`, no errors)
- My own check of finding 7: install-cron.sh `--remove` with a fake crontab (end marker before begin marker) cut 3 other lines down to 1.

Not run, reviewed by reading: this session has no Docker daemon (`docker ps`: no /var/run/docker.sock), and the local Postgres 16 has no PostGIS, pgTAP or pgvector.
- `bash infra/jobs/takedown-drill.sh`: not run (needs Docker and the ingest image)
- `npx vitest run test/worker/` with TEST_DB_NAME=tonightly_ps212: not run (needs the Supabase database)
- `supabase/tests/015_b09_api_test.sql`: not run (needs pgTAP and the migrations)

No crontab installed, no alert sent, no live database touched, no GitHub Actions.

## Founder said

(nothing)
