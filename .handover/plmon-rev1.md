# Hand-over: plmon rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch reviewed: `oracle/plmon` at 8e56021, against `main` at 59b2c2153 (`git diff 59b2c2153...oracle/plmon`, 37 files, shell and markdown only).
Report: `.review/plmon-r1.md`

## Result

Verdict: **fix needed**. 18 findings: 1 blocker, 6 majors, 8 minors, 3 lows.

- **Blocker:** the nightly backup cron line has no `--apply`, so no nightly backup is ever taken.
- **Majors:**
  - Nightly dumps share the folder, file name and pruning with `deploy.sh`'s pre-deploy backups. So `rollback --restore-db` restores the wrong backup, and pre-deploy backups are deleted after a week.
  - The fresh drill counts rows outside the dump's snapshot. A job inserted mid-run gives a false FAIL, which keeps the health check red for a week.
  - `--from-latest` logs PASS for a cut-off backup.
  - The `errors` check can never read the logs: compose.yaml needs settings that cron does not load, so the check is always SKIP and never alerts.
  - The same problem breaks the runbooks' hand-run `docker compose` commands.
  - Round 1 not fully earned: no full test run was pasted, and there is no automated test for the scripts.

## What I checked, and how

- Read every changed file against plan/04 B35, the builder's hand-over and self-check, and the staging set-up on `oracle/p2stage` (`compose.yaml`, `deploy.sh`, `Caddyfile`).
- Checked the SQL against the real tables in `supabase/migrations` (`jobs`, `worker_heartbeats`, `takedown_requests`, `budget_days`), and the API's `/health` handler and JSON log format. All of these match.
- Ran the scripts:
  - fixtures healthy and broken, and `--json`
  - alert send, repeat and recovered (log route)
  - all dry runs with failing stand-ins for docker, psql, pg_dump, pg_restore and curl: nothing was called and no file was written
- Ran against a throwaway local Postgres 16 (socket only, no port, under /var/tmp, stopped afterwards):
  - fresh drill: PASS
  - drill with a concurrent writer: false FAIL (finding 3)
  - truncated backup with `--from-latest`: PASS (finding 4)
  - nightly backup `--apply` with KEEP_BACKUPS=3: deleted the deploy.sh dump (finding 2)
  - health check live SQL: right answers for stuck, failed and overdue rows
- Ran `docker compose logs` on the real staging compose.yaml without its settings (Compose v5.7.1): refused (findings 5 and 6).
- Zero cost: holds. No accounts, deploys or sends. Secrets are named only, and the secret scan is clean. Optional free routes are named with their limits. No `main` changes, no hard-coded paths, and files stay inside the part's folders.

## Tests (full, on the branch as it is)

`pnpm turbo run ...` could not start any task in this cloud container ("Exec format error" on every task, a container problem). So I ran the same scripts with `pnpm -r --no-bail`, after building the packages they depend on:

- **lint:** 21 packages pass. `services/ingest` and `services/warehouse` need Docker, which this container lacks, so they did not run.
- **typecheck:** pass, every package.
- **test:** **fail**.
  - `packages/analytics` `test/plan.test.ts`: "missing buzz_label_shown". This is not caused by this branch: it touches nothing in `packages/`, `apps/`, `services/` or `docs/product/`, so it fails on main at 59b2c2153 too (B46 added the event to docs/product/18 but not to the tracking plan).
  - `apps/api`, `services/ingest`, `services/warehouse` need the Supabase container or Docker and could not run here.
  - Everything else passes. `apps/mobile` was run separately: 395 passed.
- The branch's own change has no automated test (finding 7). My script checks are listed above.

## Not checked

- The live HTTP checks and the real Docker or Supabase paths: there is no staging stack in a cloud session.
- Whether Supabase's `postgres` role can restore every extension in the scratch database.

## Founder said

(nothing)
