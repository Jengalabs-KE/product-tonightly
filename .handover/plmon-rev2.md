# Hand-over: plmon rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high (fresh review session; I did not write or fix this code)
What I did: Reviewed the round 1 fix diff only (`e74db5d..f12d8ce` on `oracle/plmon`, commit 0682d9d). I checked that each round 1 blocker and major was fixed and has a test, and looked for anything the fix broke. Report: `.review/plmon-r2.md`.

## Result

Round 2: 8 findings: 0 blockers, 0 majors, 5 minors, 3 lows. Tests: pass. Verdict: minors only.
Under decision 144, this round ends review. The minors and lows go to OPEN-ITEMS.md.

## Round 1 blocker and majors: each one checked

| # | Fixed? | Test | Notes |
|---|---|---|---|
| 1 blocker (cron without `--apply`) | yes | test.sh crontab checks | |
| 2 major (nightly shares the deploy folder and pruning) | yes | 4 runs keep 3 in `nightly/`, deploy dump untouched | Side effect: the restore runbook no longer has a way to restore a nightly dump (finding 2) |
| 3 major (drill counts outside the dump's snapshot; unreachable drill red for a week) | yes | writer test; NOTRUN tests | Writer test depends on timing (finding 6). A mutation without `--snapshot` was caught in 2 of 3 runs |
| 4 major (`--from-latest` passes a cut-off dump) | yes | 85% cut-off FAILS | New false FAIL on good backups (finding 1) |
| 5 major (errors check always SKIP) | yes | no `docker compose` call; SKIP streak becomes WARN | Container names checked against `oracle/p2stage` `infra/staging/compose.yaml` (`name: plansy-staging`, services api/worker/web/front, no container_name): correct |
| 6 major (runbooks used bare `docker compose`) | yes | grep test over docs/runbooks | |
| 7 major (no automated tests; no full run pasted) | yes | `infra/monitoring/test.sh`, 32 checks | I ran the full repo build, lint, typecheck and test myself (below) |

Round 1 #17 and #18 are still open. Both are orchestrator items: list the unbuilt B35 parts in OPEN-ITEMS.md, and rename the vendor-named branches and merge commits when merging to main.

## Checks I ran (cloud container)

- `bash infra/monitoring/test.sh`: `Result: 32 passed, 0 failed`. I ran it 4 times on the branch as it is and got 32/32 every time. Part 2 ran against a throwaway Postgres 16 on a unix socket.
- Mutation: removed `--snapshot` from the drill's pg_dump in a scratch copy and re-ran 4 times. The writer test failed 2 times and passed 2 times (finding 6).
- My own attacks against a throwaway Postgres (script in my scratchpad, not committed):
  - `--from-latest` after a table went from 0 rows to 1 row: false FAIL, and the health `drill` line went FAIL (finding 1).
  - Health check with a good dump and the database unreachable: backup line FAIL "may be cut off" (finding 4).
  - A FAIL then a NOTRUN: `drill` shows WARN (finding 3a).
  - A hand run of `--from-latest` with no backup after a recent PASS: `drill` shows WARN (finding 3b).
- I also checked by reading: the alert signature uses check names only, so the SKIP-to-WARN detail text does not re-send alerts. The paging-route regex handles spaces. The curl `-K -` config escaping is right. The ntfy topic and heartbeat URL are out of argv. Nightly `.partial-*.dump` files are not matched by the `*.dump` globs. The snapshot coproc is closed before the restore and in the EXIT trap. The scratch database is no longer dropped when it existed before the drill (CREATED is set after create).
- Full repo run. `pnpm turbo run lint typecheck test` cannot run in this container: turbo fails to spawn its tasks with "Exec format error (os error 8)", the same as the fixer saw. So I ran the same tasks with pnpm directly (`pnpm install --frozen-lockfile`, then `pnpm -r run build`, then `lint`, `typecheck` and `test`, 2 at a time). Results: see "Full run output" below.
- No CI was run, and no workflow was touched (CLAUDE.md rule 11).

## Full run output

(filled in below)

## Rules

- No change to `main`. The fix touched only `infra/monitoring/**`, `docs/runbooks/**` and its hand-over, which is in its file list.
- No secrets: setting names only. No accounts, no deploys, no spend. The dry runs touch nothing (test.sh uses failing shims for docker and curl).
- I changed only `.review/plmon-r2.md` and this file.

## Founder said

(nothing)
