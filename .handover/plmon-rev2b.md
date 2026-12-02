# plmon-rev2b: review round 2, redone

Status: finished
Model and effort I ran as: opus (Opus 5.5), high. A fresh review session: I did not write or fix this code.
Branch: oracle/plmon-rev2b-a1 (server: committed, not pushed)

## Result

Round 2 (redone): 10 findings: 1 blocker, 1 major, 5 minors, 3 lows. Verdict: fix needed. Tests: pass.
Report: `.review/plmon-r2.md`.

- **Blocker (new, proven on the server):** with its default settings, the fresh restore drill FAILS on every run on the real Supabase image, though the backup is good. 22 pg_restore errors from Supabase-owned objects are not on the allow-list (PostGIS spatial_ref_sys, vault, realtime, default privileges). With every error allowed, the same run restores all 194 tables identically. Once cron is on, the `drill` line would stay red and alert every hour. Fix1 brought this in. The earlier round 2 flagged it only as a possible minor (#5).
- **Major (new):** on oracle/p2stage (77c171a, 2 Dec, not on main yet), `deploy.sh` now backs up only the app schemas. The drill and the nightly backup still dump the whole database, while saying they use "the same command". A `--from-latest` drill on a deploy.sh-style backup FAILS with 332 errors (checked).
- **Minor (new):** `test.sh` part 2 never runs on jenga-cloud (no Postgres server binaries outside Docker), so neither problem above can show up in the suite.
- The earlier round 2's 5 minors and 3 lows: I checked each against the code. #1-#4 and #6-#8 are still open (fix2 did not touch them). #5 became the blocker above.
- Fix2 (analytics buzz events + migration): clean; details in the report.

## Round 1 blocker and majors

| # | Fixed? | Note |
|---|---|---|
| 1 blocker (cron without `--apply`) | yes | test.sh crontab checks pass |
| 2 major (nightly shared deploy folder) | yes | but the dump scope now differs from deploy.sh (finding 2) |
| 3 major (drill counts outside the snapshot) | yes | snapshot export + `pg_dump --snapshot`; NOTRUN |
| 4 major (`--from-latest` passed a cut-off dump) | yes | but the same rule fails every good fresh drill on Supabase (finding 1) |
| 5 major (errors check always SKIP) | yes | `docker logs` on container names |
| 6 major (runbooks used bare compose) | yes | grep test passes |
| 7 major (no automated tests) | yes | test.sh exists; part 2 skips on the server (finding 3) |

## Tests (targeted only, each `timeout 900`, heavy ones through the gate)

- `bash infra/monitoring/test.sh` (through the heavy gate, waited 205 s for a slot): `Result: 20 passed, 0 failed, part 2 skipped`. Part 2 printed `SKIP  no Postgres server binaries here: part 2 not run`.
- `pnpm exec vitest run` in packages/analytics (through the heavy gate; `pnpm install --frozen-lockfile --filter @tonightly/analytics...` first, which ended with the usual harmless ERR_PNPM_IGNORED_BUILDS): `Test Files  3 passed (3)` / `Tests  39 passed (39)`.
- The migration: `TEST_DB_NAME=tonightly_plmon_rev2b bash apps/api/scripts/test-db.sh`: `Built tonightly_plmon_rev2b from 43 migrations.` b46_04 sorts last and applied cleanly. Its plan holds the buzz events (80 events). `private.track_events` accepted good buzz events and refused a bad or missing `kind` (rolled-back transaction).
- Drill attacks on that throwaway database (never staging; my own scratch backups folder in the session scratchpad; scratch database `tonightly_plmon_rev2b_drill`):
  - `backup-drill.sh --apply`, defaults: FAIL "permission denied for table spatial_ref_sys" (22 error lines).
  - Same with `DRILL_ALLOWED_ERRORS=.`: PASS, "194 tables identical", restore 8 s.
  - A full restore by hand, to list every distinct error: listed in report finding 1.
  - `--from-latest` on an app-schemas-only dump (as deploy.sh on p2stage makes it): FAIL, 332 error lines.
- Afterwards I dropped both throwaway databases (checked: none named `tonightly_plmon%` is left) and deleted the dumps inside the container.
- No CI was run, no workflow touched, no cron installed, no alert sent, nothing run with `--apply` against staging.

## Rules

Checked the whole task diff (59b2c21...HEAD): no AI vendor name, no home-folder path, no workflow, no secret, no personal data, ports in 5180-5189 (test.sh uses a unix socket only). No change to `main`. I changed only `.review/plmon-r2.md` and this file.

## For the orchestrator

- Finding 2 is about how plmon and p2stage fit together. Whoever fixes it needs to read `infra/staging/deploy.sh` on oracle/p2stage (APP_SCHEMAS). Better still, the schema list should live in one place both scripts read.
- Round 1 #17 (unbuilt B35 parts in OPEN-ITEMS.md) and #18 (vendor-named branches and merge commits, to be renamed at merge to main) are still orchestrator items.

## Founder said

(nothing: Nilay typed nothing in this session)
