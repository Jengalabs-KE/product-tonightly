Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 1 blocker and 6 majors of review round 1 (plus minors #8-#16 on lines I changed). Added `infra/monitoring/test.sh` (32 checks).
Files changed: infra/monitoring/{alert.sh,backup-drill.sh,healthcheck.sh,nightly-backup.sh,crontab.example,monitoring.env.example,README.md,test.sh (new)}, docs/runbooks/{outage,full-disk,restore}.md, .handover/plmon-fix1.md

## Fix table
| # | Finding | Change | Test (in test.sh) |
|---|---|---|---|
| 1 blocker | cron backup had no `--apply` | `crontab.example` nightly line now `nightly-backup.sh --apply` | "crontab: nightly backup and drill lines both have --apply" |
| 2 major | nightly shared folder/prune with deploy.sh | nightly writes `backups/nightly/<db>-nightly-<ts>.dump`, prunes only there; drill `--from-latest` and health check read both folders; runbook restore.md + crontab comment corrected | "4 runs keep 3 in backups/nightly/, the deploy.sh dump is untouched"; "nothing written to the folder deploy.sh reads" |
| 3 major | drill counts after the dump, false FAIL; unreachable drill red for a week | one psql session opens a repeatable-read txn, `pg_export_snapshot()`; `pg_dump --snapshot`; counts in the same txn. Drill that cannot start (db missing, scratch exists, no backup, no snapshot) logs `NOTRUN`; health check shows WARN, not FAIL | "fresh drill PASSES while a writer inserts" (writer every 20 ms); "NOTRUN ... a warning"; "drill line is WARN after a NOTRUN" |
| 4 major | `--from-latest` passed a cut-off dump | FAIL on non-zero pg_restore with no error line, or any `pg_restore: error:` line not on the allow-list (`DRILL_ALLOWED_ERRORS`); FAIL when a table with rows in staging is missing/empty in the restore (both modes) | "a backup cut to 85% FAILS"; "a table with rows in staging that is missing in the restore FAILS"; "a good newest backup PASSES" |
| 5 major | errors check always SKIP (compose vars) | reads `docker logs --since` on `plansy-staging-api-1` / `-worker-1` (overridable); a check SKIP for `SKIP_WARN_RUNS` (6) scheduled runs in a row becomes WARN | "no 'docker compose' call"; "a check that stays SKIP for 3 runs becomes WARN" |
| 6 major | runbooks used bare `docker compose` | outage.md, full-disk.md, restore.md use `docker logs/restart/stop` on the container names | "runbooks: no hand-run docker compose outside rotate-a-key.md" |
| 7 major | no automated tests, no full run pasted | `infra/monitoring/test.sh`: crontab, fixtures, dry runs with failing shims, alert send/repeat/recovered/escaping, SKIP streak, nightly + drill + cut-off + concurrent writer against a throwaway Postgres 16 on a unix socket | output below |
| 8 minor | only 3 schemas counted | counts every schema except system and Supabase-managed ones | "ranking and pseudo schemas are counted too (4 tables)" |
| 9 minor | trap after dump | trap and cleanup set before the dump | "a failed pg_dump leaves no file in backups/drill" |
| 10 minor | fixture + alert paged | `--fixture` with `--alert` exits 2 | "--fixture with --alert is refused" |
| 11 minor | backup check read age only | newest dump is read in full with `pg_restore -f /dev/null` (once per file, cached when `--alert`). I found `pg_restore --list` does NOT catch a dump cut at 85% (checked), so I did not use it; nightly-backup step 3 uses the full read too | "same cut-off backup shows FAIL on the backup line" |
| 12 minor | log route counted as delivered | with a paging route in ALERT_ROUTES, alert.sh exits 1 unless a paging route delivered, so no state file and the next run retries | "ntfy failed, log written: exit 1"; "log-only delivery does not count ..." |
| 13 minor | ntfy topic / heartbeat URL in argv | passed with `curl -K -` on stdin | "ntfy topic is on curl's stdin, not in its command line" |
| 14 minor | SMTP password not escaped | `\` and `"` escaped | "password with a quote and a backslash is escaped" |
| 15 minor | disk: repo fs only | also `docker info` DockerRootDir when readable; max of both | "full Docker disk = FAIL" |
| 16 low | jq/curl not listed | README step 0 lists tools | quote: README "Tools needed on the server: ... `jq` ..." |

Not done (outside my file list or not a blocker/major): #17 (OPEN-ITEMS.md is outside my files; orchestrator to list the unbuilt B35 parts), #18 (orchestrator naming at merge). #7 note: CLAUDE.md rule 11 (test lean) vs decision 144 (6) is for the orchestrator to settle; I ran the full monitoring suite and tried the full turbo run (see limits).

Tests run and result:
- `bash infra/monitoring/test.sh`: pass. Last lines: `ok    healthcheck: the drill line is WARN after a NOTRUN` / `Result: 32 passed, 0 failed`.
- Same test.sh against the OLD scripts (commit e74db5d): `Result: 12 passed, 20 failed` (crontab, alert exit, argv leak, escaping, SKIP streak, runbooks, nightly folders, writer drill, trap, NOTRUN all fail before the fix). One old-code result is not a fair before/after: the cut-off `--from-latest` test also failed (as FAIL) on old code in my setup, so I make no claim from it; the review's own run showed the old PASS.
- `bash infra/monitoring/healthcheck.sh --dry-run`: pass, `Dry run finished: 12 checks listed, nothing changed.`
- `bash infra/monitoring/backup-drill.sh` (dry): `Dry run finished: 9 steps listed, nothing touched.`
- `bash infra/monitoring/nightly-backup.sh` (dry): `Dry run finished: 5 steps listed, nothing touched.`
- Fixtures: healthy exit 0, broken exit 1 (inside test.sh).
- `bash -n` on every script: pass.
- `pnpm turbo run lint typecheck test`: NOT RUN OK. Cloud box has no node_modules; `pnpm install --frozen-lockfile` stopped at "Ignored build scripts" and turbo then failed with "unable to spawn child process: Exec format error", `Tasks: 0 successful, 55 total`. This is the container, not my change (I touched no JS/TS). Run it on the server.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: yes, table above; test.sh 32/32 green.
- No file outside the list changed: `git diff --stat` shows only infra/monitoring/** and docs/runbooks/** plus this hand-over (checked before commit).
- Hand-over says `Status: finished` and is pushed: yes.

Known limits:
- Container names `plansy-staging-api-1`, `-worker-1`, `-web-1`, `-front-1` come from the review text and the compose project name; oracle/p2stage is not on this remote, so I could not read compose.yaml. Override with `STAGING_API_CONTAINER` / `STAGING_WORKER_CONTAINER`. The runbooks use the same names (web, front assumed).
- Snapshot drill and error allow-list were tested on Postgres 16 outside Docker, not on the real Supabase image; the allow-list may need one pass on the first real run.
- `from-latest` now FAILS for an older backup that predates a table that has since gained rows (the review's rule); read the "LOST" lines if so.
- Docker data disk is only checked when the user can `df` it.
- Full turbo lint/typecheck/test not run (see above).

What is left or risky: first run on the real server; #17 and #18 for the orchestrator.

## Founder said
nothing
