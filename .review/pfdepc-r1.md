Round: 1
Findings: 2
Blockers: 0
Majors: 0

1. [minor] docs/ops/TESTER-CODES.md:33 (on `origin/main`, added after this branch was cut)
   The `dc()` helper on this page is a staging compose command with no project name, so the merged tree still has one that a shell setting can redirect.
   Input: the same flags with `COMPOSE_PROJECT_NAME=other` and `ps -a` list no containers, although staging is running. So `dc exec api ... tester-codes.js make`, `list` or `cancel` would not reach staging. The page uses only `exec`, so it starts no second set.
   Smallest fix: after the merge, write `dc() { docker compose -p plansy-staging --env-file ...` on that line.

2. [low] infra/staging/test-staging.sh:210
   The "every written compose command" check reads only the staging scripts, `STAGING.md` and `rotate-a-key.md`, and only some subcommands. The check on what `deploy.sh` really runs is not affected.
   Inputs that wrongly pass (exit 0):
   - `docker compose rm -sf tunnel`, `docker compose exec api sh` and `docker compose restart api` added to `STAGING.md`
   - the merged tree, with finding 1 in it
   - `-p "${COMPOSE_PROJECT_NAME:-x}"` added after `--project-directory` in `deploy.sh` (a later `-p`; unlikely in practice)
   Smallest fix: read `docs/ops/*.md`, and add `rm|exec|restart|run` to the list of subcommands.

## Points of the brief

| Point | Result | Input used |
| --- | --- | --- |
| 1. List every compose call | Done, and the list is right | My own search of the whole repository: one call in `deploy.sh` (`compose()`), one in `test-staging.sh` (`cfg()`), five in `STAGING.md`, one in `rotate-a-key.md` |
| 2. Test with a stand-in `docker`, failing first | Done | New test file on the old code: exit 1, both "names plansy-staging" checks fail. With only `deploy.sh` old: exit 1, both fail. On the branch: exit 0 |
| 3. Smallest fix, and the documents | Done | `-p plansy-staging` in the one function that every `deploy.sh` call goes through, and in all six document commands |
| Covers every compose call | True for the scripts | `config`, `build`, `up`, `ps`, `stop` and `down` are all seen by the stand-in |

## What I tried

- **All commands, with my own stand-in `docker`:** 12 forms of `deploy.sh` (dry and `--apply`), each with no profile, `fixed-link` and `*`, with `COMPOSE_PROJECT_NAME=other` in the shell and `fromfile` in the settings file. Old code: every compose call unnamed. New code: none unnamed, all exit 0.
- **Real Docker Compose, `config` only (reads files):** with `other` in the shell the old code gives `name: other` and the new code gives `name: plansy-staging`. The same holds for a name in the settings file.
- **What a normal caller sees:** no change. With no name set, old and new both give `plansy-staging`, which is the project the running containers carry.
- **Broken on purpose:** a misspelt name, a name read from the shell, and `docker-compose` in place of `docker compose` all make the tests fail, as they should.
- **Beside the task:** the two documents are outside `infra/staging/**`, but step 3 asks for them. Nothing else changed.
- **The job's open question:** its monitoring test built a throw-away database in the shared database container and did not confirm it was dropped. No `tonightly_plmonmon` database is there now.

## Merge with today's main

Clean, no conflicts (`origin/main` at 11a3e8cd5). `test-staging.sh` and the runbook test pass on the merged tree. Only finding 1 needs a hand edit.

## Tests run

- `bash -n` on both scripts: clean.
- `infra/staging/test-staging.sh`: exit 0 on the branch and on the merged tree.
- `services/ingest/tests/test_staging_runbook.py` (it reads `STAGING.md`): 15 passed on each.
- `infra/monitoring/test.sh` on the branch (it reads the runbooks): 52 passed, 0 failed. I skipped its database parts on purpose: they test backups, which this change does not touch, inside the container that holds staging.
- `deploy.sh --apply` was run only with a stand-in `docker`. No staging container was touched.

Tests: pass
Verdict: minors only
